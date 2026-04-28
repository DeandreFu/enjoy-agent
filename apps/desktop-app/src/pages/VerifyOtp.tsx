import { useState } from "react";
import { useForm } from "@tanstack/react-form";
import * as z from "zod";
import { Loader2, MailCheckIcon } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { cn } from "@/lib/utils";

const otpSchema = z.object({
  otp: z
    .string()
    .length(6, "请输入 6 位验证码")
    .regex(/^\d{6}$/, "验证码只能包含数字"),
});

type Props = {
  email: string;
  onSuccess: () => void;
  onBack: () => void;
};

function toFieldErrors(errors: Array<unknown>): Array<{ message?: string }> {
  return errors.flatMap((e): Array<{ message?: string }> => {
    if (e === null || e === undefined || e === false) return [];
    if (typeof e === "string") return [{ message: e }];
    if (typeof e === "object" && "message" in (e as object)) {
      const obj = e as Record<string, unknown>;
      return [
        {
          message:
            typeof obj["message"] === "string"
              ? obj["message"]
              : String(obj["message"]),
        },
      ];
    }
    return [{ message: String(e) }];
  });
}

export default function VerifyOtp({ email, onSuccess, onBack }: Props) {
  const { verifyOtp } = useAuth();
  const [serverError, setServerError] = useState<string | null>(null);

  const form = useForm({
    defaultValues: { otp: "" },
    validators: { onSubmit: otpSchema },
    onSubmit: async ({ value }) => {
      setServerError(null);
      const { error } = await verifyOtp({ email, token: value.otp });
      if (error) {
        setServerError(error);
      } else {
        onSuccess();
      }
    },
  });

  return (
    <div className="flex h-screen items-center justify-center bg-background">
      <div className={cn("flex w-full max-w-sm flex-col gap-6 px-4")}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void form.handleSubmit();
          }}
          noValidate
        >
          <FieldGroup>
            {/* Header */}
            <div className="flex flex-col items-center gap-2 text-center">
              <div className="flex size-10 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                <MailCheckIcon className="size-6" />
              </div>
              <h1 className="text-xl font-bold">验证邮箱</h1>
              <FieldDescription>
                我们已向 <strong>{email}</strong> 发送了 6 位验证码，
                请在下方输入。
              </FieldDescription>
            </div>

            {/* Server error */}
            {serverError && (
              <p className="text-center text-sm text-destructive">
                {serverError}
              </p>
            )}

            {/* OTP field */}
            <form.Field name="otp">
              {(field) => {
                const isInvalid =
                  field.state.meta.isTouched && !field.state.meta.isValid;
                return (
                  <Field data-invalid={isInvalid}>
                    <FieldLabel htmlFor={field.name}>验证码</FieldLabel>
                    <Input
                      id={field.name}
                      name={field.name}
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      autoComplete="one-time-code"
                      placeholder="123456"
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={(e) => field.handleChange(e.target.value)}
                      aria-invalid={isInvalid}
                      className="tracking-[0.5em] text-center text-lg"
                    />
                    {isInvalid && (
                      <FieldError
                        errors={toFieldErrors(field.state.meta.errors)}
                      />
                    )}
                  </Field>
                );
              }}
            </form.Field>

            {/* Submit button */}
            <Field>
              <form.Subscribe
                selector={(state) => [state.isSubmitting] as const}
              >
                {([isSubmitting]) => (
                  <Button
                    type="submit"
                    className="w-full"
                    disabled={isSubmitting}
                  >
                    {isSubmitting ? (
                      <Loader2 className="mr-2 size-4 animate-spin" />
                    ) : null}
                    验证
                  </Button>
                )}
              </form.Subscribe>
            </Field>

            {/* Back link */}
            <Field>
              <Button
                type="button"
                variant="ghost"
                className="w-full"
                onClick={onBack}
              >
                返回注册
              </Button>
            </Field>
          </FieldGroup>
        </form>
      </div>
    </div>
  );
}
