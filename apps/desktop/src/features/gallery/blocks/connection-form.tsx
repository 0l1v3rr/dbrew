import { CheckCircle2Icon, PlugZapIcon } from "lucide-react";
import { useState } from "react";
import type { Engine } from "@/bindings.gen.ts";
import { EngineIcon } from "@/components/engine-icon.tsx";
import { PasswordInput } from "@/components/password-input.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldSeparator,
  FieldSet,
  FieldLegend,
} from "@/components/ui/field.tsx";
import { Input } from "@/components/ui/input.tsx";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { Switch } from "@/components/ui/switch.tsx";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group.tsx";

const engines: { label: string; value: Engine }[] = [
  { label: "PostgreSQL", value: "postgres" },
  { label: "MySQL", value: "mysql" },
  { label: "SQLite", value: "sqlite" },
  { label: "Redis", value: "redis" },
];

type TestState = "idle" | "testing" | "ok";

export function ConnectionForm(): React.JSX.Element {
  const [port, setPort] = useState("5432");
  const [testState, setTestState] = useState<TestState>("idle");
  const portInvalid = !/^\d{1,5}$/.test(port);

  return (
    <form
      className="flex flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault();
      }}
    >
      <FieldGroup>
        <div className="grid gap-4 sm:grid-cols-[1fr_12rem]">
          <Field>
            <FieldLabel htmlFor="connection-name">Name</FieldLabel>
            <Input id="connection-name" defaultValue="Shop Production" />
          </Field>
          <Field>
            <FieldLabel htmlFor="connection-engine">Engine</FieldLabel>
            <Select items={engines} defaultValue="postgres">
              <SelectTrigger id="connection-engine" className="w-full">
                <SelectValue>
                  {(value: string) => {
                    const engine = engines.find((entry) => entry.value === value);
                    return (
                      engine && (
                        <>
                          <EngineIcon engine={engine.value} size="sm" />
                          {engine.label}
                        </>
                      )
                    );
                  }}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {engines.map((engine) => (
                    <SelectItem key={engine.value} value={engine.value}>
                      <EngineIcon engine={engine.value} size="sm" />
                      {engine.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-[1fr_7rem]">
          <Field>
            <FieldLabel htmlFor="connection-host">Host</FieldLabel>
            <Input id="connection-host" placeholder="localhost" defaultValue="db.shop.internal" />
          </Field>
          <Field data-invalid={portInvalid || undefined}>
            <FieldLabel htmlFor="connection-port">Port</FieldLabel>
            <Input
              id="connection-port"
              inputMode="numeric"
              value={port}
              aria-invalid={portInvalid || undefined}
              onChange={(event) => {
                setPort(event.target.value);
              }}
            />
            {portInvalid && <FieldError>Use a number up to 65535.</FieldError>}
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="connection-user">User</FieldLabel>
            <Input id="connection-user" defaultValue="readonly" />
          </Field>
          <Field>
            <FieldLabel htmlFor="connection-password">Password</FieldLabel>
            <PasswordInput id="connection-password" defaultValue="hunter2" />
            <FieldDescription>Stored in the system keychain.</FieldDescription>
          </Field>
        </div>
        <FieldSeparator />
        <FieldSet>
          <FieldLegend variant="label">Environment</FieldLegend>
          <ToggleGroup variant="outline" size="sm" spacing={0} defaultValue={["production"]}>
            <ToggleGroupItem value="development">Development</ToggleGroupItem>
            <ToggleGroupItem value="testing">Testing</ToggleGroupItem>
            <ToggleGroupItem value="production">Production</ToggleGroupItem>
          </ToggleGroup>
          <FieldDescription>
            Production connections are marked red and read-only for AI clients by default.
          </FieldDescription>
        </FieldSet>
        <Field orientation="horizontal">
          <FieldContent>
            <FieldLabel htmlFor="connection-ssh">Connect Through SSH</FieldLabel>
            <FieldDescription>Open a tunnel to a bastion host first.</FieldDescription>
          </FieldContent>
          <Switch id="connection-ssh" />
        </Field>
        <Field orientation="horizontal" data-disabled>
          <FieldContent>
            <FieldLabel htmlFor="connection-ai-write">Allow AI Writes</FieldLabel>
            <FieldDescription>Not available for production connections.</FieldDescription>
          </FieldContent>
          <Switch id="connection-ai-write" disabled />
        </Field>
      </FieldGroup>
      <div className="flex flex-wrap items-center justify-end gap-2">
        {testState === "ok" && (
          <span className="mr-auto flex items-center gap-1.5 text-sm text-success">
            <CheckCircle2Icon className="size-4" />
            Connected in 42 ms
          </span>
        )}
        <Button
          type="button"
          variant="outline"
          disabled={testState === "testing"}
          onClick={() => {
            setTestState("testing");
            window.setTimeout(() => {
              setTestState("ok");
            }, 900);
          }}
        >
          {testState === "testing" ? (
            <Spinner data-icon="inline-start" />
          ) : (
            <PlugZapIcon data-icon="inline-start" />
          )}
          Test Connection
        </Button>
        <Button type="submit">Save</Button>
      </div>
    </form>
  );
}
