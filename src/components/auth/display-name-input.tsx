"use client";

import { useId, useRef, useState, type ChangeEvent, type CompositionEvent } from "react";
import {
  countDisplayNameCharacters,
  DISPLAY_NAME_MAX_CHARACTERS,
  limitDisplayName,
} from "@/lib/account/display-name";

type DisplayNameInputProps = {
  defaultValue?: string;
  autoComplete?: string;
  required?: boolean;
};

export function DisplayNameInput({
  defaultValue = "",
  autoComplete = "name",
  required = true,
}: DisplayNameInputProps) {
  const hintId = useId();
  const [value, setValue] = useState(() => limitDisplayName(defaultValue));
  const isComposing = useRef(false);

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const nextValue = event.currentTarget.value;
    setValue(isComposing.current ? nextValue : limitDisplayName(nextValue));
  }

  function handleCompositionEnd(event: CompositionEvent<HTMLInputElement>) {
    isComposing.current = false;
    setValue(limitDisplayName(event.currentTarget.value));
  }

  const characterCount = countDisplayNameCharacters(value);

  return (
    <>
      <input
        name="display_name"
        type="text"
        autoComplete={autoComplete}
        minLength={1}
        // HTML maxlength counts UTF-16 code units; allow 80 supplementary Unicode code points.
        maxLength={DISPLAY_NAME_MAX_CHARACTERS * 2}
        value={value}
        onChange={handleChange}
        onCompositionStart={() => { isComposing.current = true; }}
        onCompositionEnd={handleCompositionEnd}
        aria-describedby={hintId}
        required={required}
      />
      <small id={hintId}>
        Tối đa {DISPLAY_NAME_MAX_CHARACTERS} ký tự Unicode. Đã nhập {characterCount}/{DISPLAY_NAME_MAX_CHARACTERS}.
      </small>
    </>
  );
}
