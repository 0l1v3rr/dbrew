import { useEffect, useEffectEvent } from "react";

export type Hotkey = {
  key: string;
  mod?: boolean;
  shift?: boolean;
  /** Takes the key before anything that has the focus, for one the SQL editor uses too. */
  capture?: boolean;
};

export function matchesHotkey(event: KeyboardEvent, hotkey: Hotkey): boolean {
  const { key, mod = false, shift = false } = hotkey;
  return (
    event.key.toLowerCase() === key.toLowerCase() &&
    (event.metaKey || event.ctrlKey) === mod &&
    event.shiftKey === shift
  );
}

export function useHotkey(hotkey: Hotkey, onPress: (event: KeyboardEvent) => void): void {
  const handlePress = useEffectEvent(onPress);
  const { key, mod, shift, capture = false } = hotkey;

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent): void {
      if (matchesHotkey(event, { key, mod, shift })) {
        event.preventDefault();
        if (capture) {
          event.stopPropagation();
        }
        handlePress(event);
      }
    }
    window.addEventListener("keydown", onKeyDown, capture);
    return () => {
      window.removeEventListener("keydown", onKeyDown, capture);
    };
  }, [key, mod, shift, capture]);
}
