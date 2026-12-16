import { useEffect, useEffectEvent } from "react";

export type Hotkey = {
  key: string;
  mod?: boolean;
  shift?: boolean;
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
  const { key, mod, shift } = hotkey;

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent): void {
      if (matchesHotkey(event, { key, mod, shift })) {
        event.preventDefault();
        handlePress(event);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [key, mod, shift]);
}
