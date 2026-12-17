import { useEffect, useState } from "react";
import { Switch } from "@/components/ui/switch.tsx";
import { toast } from "@/components/ui/toast.tsx";
import { loadReconnect, saveReconnect } from "@/features/settings/api.ts";
import { errorMessage } from "@/lib/error-message.ts";

export function ReconnectSwitch(): React.JSX.Element {
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    let active = true;
    loadReconnect().then(
      (saved) => {
        if (active) {
          setChecked(saved);
        }
      },
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, []);

  return (
    <Switch
      aria-label="Reconnect"
      checked={checked}
      onCheckedChange={(next) => {
        setChecked(next);
        saveReconnect(next).catch((error: unknown) => {
          setChecked(!next);
          toast.add({
            title: "Could not save the setting",
            description: errorMessage(error),
            type: "error",
          });
        });
      }}
    />
  );
}
