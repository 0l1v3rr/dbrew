use std::time::Duration;

use base64::Engine as _;
use base64::engine::general_purpose::STANDARD;
use reqwest::{Client, Response, Url};

pub const MAX_ICON_BYTES: usize = 512 * 1024;
const MAX_PAGE_BYTES: usize = 1024 * 1024;

#[derive(Debug, thiserror::Error)]
pub enum FaviconError {
    #[error("Enter a website address like https://example.com")]
    InvalidUrl,
    #[error("Could not load the website: {0}")]
    Request(#[from] reqwest::Error),
    #[error("The website has no icon DBrew can use (an image up to 512 KB)")]
    NotFound,
}

/// Fetches the icon of a website once and returns it as a data URL.
pub async fn fetch_favicon(site: &str) -> Result<String, FaviconError> {
    let page = site_url(site)?;
    // reqwest is built without a crypto provider so it shares ring with sqlx and russh. rustls
    // deprecates ring for lacking post-quantum key exchange; that is fine for fetching an icon.
    #[expect(deprecated)]
    let _ = rustls::crypto::ring::default_provider().install_default();
    let client = Client::builder()
        .timeout(Duration::from_secs(10))
        .user_agent(concat!("DBrew/", env!("CARGO_PKG_VERSION")))
        .build()?;

    let response = client.get(page).send().await?;
    let base = response.url().clone();
    let mut candidates = if response.status().is_success() {
        let (html, _) = read_up_to(response, MAX_PAGE_BYTES).await?;
        icon_links(&String::from_utf8_lossy(&html), &base)
    } else {
        Vec::new()
    };
    if let Ok(fallback) = base.join("/favicon.ico") {
        candidates.push(fallback);
    }

    for candidate in candidates {
        if let Some(icon) = fetch_icon(&client, candidate).await {
            return Ok(icon);
        }
    }
    Err(FaviconError::NotFound)
}

fn site_url(site: &str) -> Result<Url, FaviconError> {
    let site = site.trim();
    let url = if site.contains("://") {
        Url::parse(site)
    } else {
        Url::parse(&format!("https://{site}"))
    }
    .map_err(|_| FaviconError::InvalidUrl)?;

    if matches!(url.scheme(), "http" | "https") && url.host_str().is_some() {
        Ok(url)
    } else {
        Err(FaviconError::InvalidUrl)
    }
}

async fn fetch_icon(client: &Client, url: Url) -> Option<String> {
    let response = client.get(url).send().await.ok()?.error_for_status().ok()?;
    let mime = image_type(response.headers().get("content-type")?.to_str().ok()?)?;
    let (body, complete) = read_up_to(response, MAX_ICON_BYTES).await.ok()?;
    (complete && !body.is_empty()).then(|| format!("data:{mime};base64,{}", STANDARD.encode(body)))
}

async fn read_up_to(
    mut response: Response,
    limit: usize,
) -> Result<(Vec<u8>, bool), reqwest::Error> {
    let mut body = Vec::new();
    while let Some(chunk) = response.chunk().await? {
        let room = limit - body.len();
        if chunk.len() > room {
            body.extend_from_slice(&chunk[..room]);
            return Ok((body, false));
        }
        body.extend_from_slice(&chunk);
    }
    Ok((body, true))
}

fn image_type(content_type: &str) -> Option<String> {
    let mime = content_type.split(';').next()?.trim().to_ascii_lowercase();
    mime.starts_with("image/").then_some(mime)
}

fn icon_links(html: &str, base: &Url) -> Vec<Url> {
    let mut icons = Vec::new();
    let mut touch_icons = Vec::new();
    for tag in link_tags(html) {
        let attributes = attributes(tag);
        let value = |name: &str| attributes.iter().find(|(n, _)| n == name).map(|(_, v)| *v);
        let (Some(rel), Some(href)) = (value("rel"), value("href")) else {
            continue;
        };
        let Ok(url) = base.join(&href.trim().replace("&amp;", "&")) else {
            continue;
        };
        let rel = rel.to_ascii_lowercase();
        if rel.split_ascii_whitespace().any(|token| token == "icon") {
            icons.push(url);
        } else if rel
            .split_ascii_whitespace()
            .any(|token| token == "apple-touch-icon")
        {
            touch_icons.push(url);
        }
    }
    icons.extend(touch_icons);
    icons
}

fn link_tags(html: &str) -> Vec<&str> {
    let lower = html.to_ascii_lowercase();
    let mut tags = Vec::new();
    let mut from = 0;
    while let Some(start) = lower[from..]
        .find("<link")
        .map(|i| from + i + "<link".len())
    {
        let Some(end) = lower[start..].find('>').map(|i| start + i) else {
            break;
        };
        if lower[start..].starts_with(|c: char| c.is_ascii_whitespace() || c == '/') {
            tags.push(&html[start..end]);
        }
        from = end;
    }
    tags
}

fn attributes(tag: &str) -> Vec<(String, &str)> {
    let mut attributes = Vec::new();
    let mut rest = tag;
    loop {
        rest = rest.trim_start_matches(|c: char| c.is_ascii_whitespace() || c == '/');
        if rest.is_empty() {
            return attributes;
        }
        let name_end = rest
            .find(|c: char| c.is_ascii_whitespace() || c == '=' || c == '/')
            .unwrap_or(rest.len());
        let name = rest[..name_end].to_ascii_lowercase();
        rest = rest[name_end..].trim_start();
        let Some(after_equals) = rest.strip_prefix('=') else {
            attributes.push((name, ""));
            continue;
        };
        let after_equals = after_equals.trim_start();
        let (value, next) = match after_equals.chars().next() {
            Some(quote @ ('"' | '\'')) => {
                let quoted = &after_equals[1..];
                let end = quoted.find(quote).unwrap_or(quoted.len());
                (&quoted[..end], quoted.get(end + 1..).unwrap_or(""))
            }
            _ => after_equals.split_at(
                after_equals
                    .find(|c: char| c.is_ascii_whitespace())
                    .unwrap_or(after_equals.len()),
            ),
        };
        attributes.push((name, value));
        rest = next;
    }
}

#[cfg(test)]
mod tests {
    use tokio::io::{AsyncReadExt, AsyncWriteExt};
    use tokio::net::TcpListener;

    use super::*;

    fn base() -> Url {
        Url::parse("https://example.com/shop/").unwrap()
    }

    fn links(html: &str) -> Vec<String> {
        icon_links(html, &base())
            .into_iter()
            .map(String::from)
            .collect()
    }

    #[test]
    fn adds_https_to_a_bare_host() {
        assert_eq!(
            site_url(" example.com ").unwrap().as_str(),
            "https://example.com/"
        );
    }

    #[test]
    fn rejects_an_address_that_is_not_a_website() {
        assert!(matches!(
            site_url("ftp://example.com"),
            Err(FaviconError::InvalidUrl)
        ));
    }

    #[test]
    fn rejects_an_empty_address() {
        assert!(matches!(site_url("  "), Err(FaviconError::InvalidUrl)));
    }

    #[test]
    fn resolves_icon_links_against_the_page() {
        let html = r#"<head><link rel="icon" href="/favicon.svg"><link rel='shortcut icon' href=img/icon.png></head>"#;

        assert_eq!(
            links(html),
            [
                "https://example.com/favicon.svg",
                "https://example.com/shop/img/icon.png"
            ]
        );
    }

    #[test]
    fn prefers_icons_over_apple_touch_icons() {
        let html =
            r#"<LINK REL="apple-touch-icon" HREF="/touch.png" /><link href="/a.ico" rel="icon">"#;

        assert_eq!(
            links(html),
            ["https://example.com/a.ico", "https://example.com/touch.png"]
        );
    }

    #[test]
    fn skips_links_that_are_not_icons() {
        let html =
            r#"<link rel="stylesheet" href="/s.css"><link rel="mask-icon" href="/m.svg"><linked>"#;

        assert!(links(html).is_empty());
    }

    #[test]
    fn decodes_ampersands_in_icon_links() {
        let html = r#"<link rel="icon" href="/icon.png?v=1&amp;s=32">"#;

        assert_eq!(links(html), ["https://example.com/icon.png?v=1&s=32"]);
    }

    #[test]
    fn reads_the_image_type_without_parameters() {
        assert_eq!(
            image_type("Image/SVG+XML; charset=utf-8").as_deref(),
            Some("image/svg+xml")
        );
    }

    #[test]
    fn rejects_a_type_that_is_not_an_image() {
        assert_eq!(image_type("text/html"), None);
    }

    async fn serve(routes: Vec<(&'static str, &'static str, Vec<u8>)>) -> String {
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let address = listener.local_addr().unwrap();
        tokio::spawn(async move {
            while let Ok((mut stream, _)) = listener.accept().await {
                let mut request = vec![0; 4096];
                let read = stream.read(&mut request).await.unwrap();
                let request = String::from_utf8_lossy(&request[..read]).into_owned();
                let path = request.split_whitespace().nth(1).unwrap_or("/");
                let response = match routes.iter().find(|(route, ..)| *route == path) {
                    Some((_, content_type, body)) => [
                        format!(
                            "HTTP/1.1 200 OK\r\nContent-Type: {content_type}\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
                            body.len()
                        )
                        .into_bytes(),
                        body.clone(),
                    ]
                    .concat(),
                    None => b"HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"
                        .to_vec(),
                };
                stream.write_all(&response).await.unwrap();
            }
        });
        format!("http://{address}")
    }

    #[tokio::test]
    async fn fetches_the_icon_the_page_links_to() {
        let site = serve(vec![
            (
                "/",
                "text/html",
                br#"<link rel="icon" href="/icon.png">"#.to_vec(),
            ),
            ("/icon.png", "image/png", b"png".to_vec()),
            ("/favicon.ico", "image/x-icon", b"ico".to_vec()),
        ])
        .await;

        assert_eq!(
            fetch_favicon(&site).await.unwrap(),
            "data:image/png;base64,cG5n"
        );
    }

    #[tokio::test]
    async fn falls_back_to_favicon_ico() {
        let site = serve(vec![
            (
                "/",
                "text/html",
                br#"<link rel="icon" href="/missing.png">"#.to_vec(),
            ),
            ("/favicon.ico", "image/x-icon", b"ico".to_vec()),
        ])
        .await;

        assert_eq!(
            fetch_favicon(&site).await.unwrap(),
            "data:image/x-icon;base64,aWNv"
        );
    }

    #[tokio::test]
    async fn rejects_an_icon_over_the_size_limit() {
        let site = serve(vec![(
            "/favicon.ico",
            "image/x-icon",
            vec![0; MAX_ICON_BYTES + 1],
        )])
        .await;

        assert!(matches!(
            fetch_favicon(&site).await,
            Err(FaviconError::NotFound)
        ));
    }
}
