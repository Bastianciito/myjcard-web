"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { useReturnFocus } from "@/components/use-return-focus";
import { apiClient } from "@/lib/api/client";
import { allPresets, type Preset } from "@/lib/api/lists";
import { attempt, type Failure } from "@/lib/api/outcome";
import { failureText } from "@/lib/failures";
import { messages } from "@/messages/es";

import { PresetForm } from "./preset-form";

type Listed = Preset[] | "failed" | undefined;

function RemovePreset({
  preset,
  onDone,
  onClose,
}: {
  preset: Preset;
  onDone: () => void;
  onClose: () => void;
}) {
  const [failure, setFailure] = useState<Failure>();
  const [isSending, setIsSending] = useState(false);

  async function remove() {
    if (isSending) {
      return;
    }
    setIsSending(true);
    setFailure(undefined);
    const outcome = await attempt(() =>
      apiClient().DELETE("/api/v1/presets/{preset_id}", {
        params: { path: { preset_id: preset.id } },
      }),
    );
    if (outcome.ok || outcome.failure.status === 404) {
      onDone();
      return;
    }
    setFailure(outcome.failure);
    setIsSending(false);
  }

  return (
    <Dialog title={messages.presets.deleteTitle(preset.name)} onClose={onClose}>
      <div className="flex flex-col gap-4">
        <p>{messages.presets.deleteWarning(preset.name)}</p>
        <p role="alert" className="text-sm text-destructive empty:-mt-4">
          {failure && failureText(failure)}
        </p>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            {messages.common.cancel}
          </Button>
          <Button aria-disabled={isSending} onClick={remove}>
            {isSending ? messages.common.deleting : messages.common.delete}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

function PresetItem({
  preset,
  onEdit,
  onRemove,
}: {
  preset: Preset;
  onEdit: () => void;
  onRemove: (opener: HTMLElement) => void;
}) {
  const retention = String(preset.desired_retention).replace(".", ",");
  return (
    <li className="flex flex-col items-start gap-2 rounded-md border p-3">
      <h2 className="text-lg font-medium break-words">{preset.name}</h2>
      {preset.is_default && (
        <p className="text-sm font-medium">{messages.presets.default}</p>
      )}
      <p className="text-sm text-muted-foreground">
        {messages.presets.summary(
          preset.options.new_per_day,
          preset.options.reviews_per_day,
          retention,
        )}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          size="sm"
          aria-label={messages.presets.editOf(preset.name)}
          onClick={onEdit}
        >
          {messages.presets.edit}
        </Button>
        {!preset.is_default && (
          <Button
            variant="outline"
            size="sm"
            aria-label={messages.presets.deleteOf(preset.name)}
            onClick={(event) => onRemove(event.currentTarget)}
          >
            {messages.common.delete}
          </Button>
        )}
      </div>
      {preset.is_default && (
        <p className="text-sm text-muted-foreground">
          {messages.presets.defaultStays}
        </p>
      )}
    </li>
  );
}

export function PresetSettings() {
  const [presets, setPresets] = useState<Listed>();
  const [editing, setEditing] = useState<{ preset?: Preset }>();
  const [removing, setRemoving] = useState<{
    preset: Preset;
    opening: number;
  }>();
  const openings = useRef(0);
  const [isGone, setIsGone] = useState(false);
  const [returns, setReturns] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const opened = useRef<object>(undefined);
  const remember = useReturnFocus(removing !== undefined, heading, presets);

  const load = useCallback(async () => {
    const outcome = await allPresets();
    setPresets(outcome.ok ? outcome.data : "failed");
  }, []);

  useEffect(() => {
    void allPresets().then((outcome) =>
      setPresets(outcome.ok ? outcome.data : "failed"),
    );
  }, []);

  useEffect(() => {
    if (returns > 0) {
      heading.current?.focus();
    }
  }, [returns]);

  function backToList() {
    opened.current = undefined;
    setEditing(undefined);
    setRemoving(undefined);
    setReturns((count) => count + 1);
  }

  function finish(target: object, isGoneNow = false) {
    if (opened.current !== target) {
      void load();
      return;
    }
    setIsGone(isGoneNow);
    setPresets(undefined);
    backToList();
    void load();
  }

  function edit(preset?: Preset) {
    const target = { preset };
    opened.current = target;
    setIsGone(false);
    setEditing(target);
  }

  function remove(preset: Preset, element: HTMLElement) {
    remember({ element });
    openings.current += 1;
    const target = { preset, opening: openings.current };
    opened.current = target;
    setRemoving(target);
  }

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-6 px-4 py-6">
      <h1
        ref={heading}
        tabIndex={-1}
        className="text-3xl font-semibold tracking-tight"
      >
        {messages.presets.heading}
      </h1>
      <p aria-live="polite" className="text-sm font-medium empty:-mb-6">
        {isGone && messages.presets.gone}
      </p>
      {editing ? (
        <PresetForm
          preset={editing.preset}
          onDone={() => finish(editing)}
          onGone={() => finish(editing, true)}
          onCancel={backToList}
        />
      ) : (
        <>
          <p className="text-muted-foreground">{messages.presets.lead}</p>
          {presets === undefined && <p>{messages.common.loading}</p>}
          {presets === "failed" && (
            <div className="flex flex-col items-start gap-3">
              <p role="alert" className="text-destructive">
                {messages.presets.failed}
              </p>
              <Button
                variant="outline"
                onClick={() => {
                  setPresets(undefined);
                  void load();
                }}
              >
                {messages.common.retry}
              </Button>
            </div>
          )}
          {Array.isArray(presets) && (
            <>
              <Button className="self-start" onClick={() => edit()}>
                {messages.presets.create}
              </Button>
              <ul className="flex flex-col gap-3">
                {presets.map((preset) => (
                  <PresetItem
                    key={preset.id}
                    preset={preset}
                    onEdit={() => edit(preset)}
                    onRemove={(opener) => remove(preset, opener)}
                  />
                ))}
              </ul>
            </>
          )}
        </>
      )}
      {removing && (
        <RemovePreset
          key={removing.opening}
          preset={removing.preset}
          onDone={() => finish(removing)}
          onClose={() =>
            setRemoving((current) =>
              current === removing ? undefined : current,
            )
          }
        />
      )}
    </main>
  );
}
