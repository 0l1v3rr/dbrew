import { EyeIcon, EyeOffIcon } from "lucide-react";
import { useState } from "react";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group.tsx";

export type PasswordInputProps = Omit<React.ComponentProps<typeof InputGroupInput>, "type"> & {
  /** Shows the password from the start. Give the input a new key to show another one. */
  defaultVisible?: boolean;
  /** More buttons, before the one that shows the password. */
  actions?: React.ReactNode;
};

export function PasswordInput({
  defaultVisible = false,
  actions,
  ...props
}: PasswordInputProps): React.JSX.Element {
  const [visible, setVisible] = useState(defaultVisible);

  return (
    <InputGroup>
      <InputGroupInput type={visible ? "text" : "password"} autoComplete="off" {...props} />
      <InputGroupAddon align="inline-end">
        {actions}
        <InputGroupButton
          size="icon-xs"
          aria-label={visible ? "Hide Password" : "Show Password"}
          aria-pressed={visible}
          onClick={() => {
            setVisible((current) => !current);
          }}
        >
          {visible ? <EyeOffIcon /> : <EyeIcon />}
        </InputGroupButton>
      </InputGroupAddon>
    </InputGroup>
  );
}
