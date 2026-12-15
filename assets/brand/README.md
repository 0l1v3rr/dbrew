# dbrew Brand Pack

The icon is "Grid strata": data layers whose top layer is a grid with a selected range. Colors and
usage rules are in [docs/design.md](../../docs/design.md).

| File                 | Use                                                                                   |
| -------------------- | ------------------------------------------------------------------------------------- |
| `app-icon.svg`       | Source for the app icons (Apple 1024 grid, 824 tile). Run `pnpm icons` after editing. |
| `app-icon-light.svg` | Light variant on the same grid                                                        |
| `dbrew.icon`         | Liquid Glass icon for macOS 26 (Icon Composer), layered                               |
| `icon-dark.svg`      | Full-bleed tile, for web, README and the app UI                                       |
| `icon-light.svg`     | Full-bleed tile, light                                                                |
| `glyph.svg`          | Mark without the tile, for dark backgrounds                                           |
| `glyph-on-light.svg` | Mark without the tile, for light backgrounds                                          |
| `glyph-mono.svg`     | Single color (`currentColor`), for tray and template icons                            |
| `lockup-dark.svg`    | Icon and wordmark, for dark backgrounds                                               |
| `lockup-light.svg`   | Icon and wordmark, for light backgrounds                                              |
| `social-preview.png` | GitHub social preview, 1280x640                                                       |
| `png/`               | PNG exports in common sizes                                                           |

The platform icons the app ships with are generated into `apps/desktop/src-tauri/icons/`.

The lockups use Inter for the wordmark and fall back to the system font where Inter is missing.

Do not stretch, recolor or add effects to the icon. Keep clear space of at least a quarter of the
icon size around it.
