import glyphLight from "@repo/assets/brand/glyph-on-light.svg";
import glyphDark from "@repo/assets/brand/glyph.svg";
import tileDark from "@repo/assets/brand/icon-dark.svg";
import tileLight from "@repo/assets/brand/icon-light.svg";
import { useDarkMode } from "@/hooks/use-dark-mode.ts";

const sources = {
  glyph: { light: glyphLight, dark: glyphDark },
  tile: { light: tileLight, dark: tileDark },
};

export type BrandMarkProps = {
  variant: keyof typeof sources;
  className?: string;
};

export function BrandMark({ variant, className }: BrandMarkProps): React.JSX.Element {
  const dark = useDarkMode();

  return (
    <img
      src={sources[variant][dark ? "dark" : "light"]}
      alt=""
      draggable={false}
      className={className}
    />
  );
}
