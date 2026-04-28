import { useState } from "react";
import { useForm } from "@tanstack/react-form";
import * as z from "zod";
import { Loader2, BotMessageSquareIcon } from "lucide-react";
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

const loginSchema = z.object({
  email: z.string().email("请输入有效的邮箱地址"),
  password: z.string().min(8, "密码至少需要 8 位"),
});

type Props = {
  onSuccess: () => void;
  onSignUp: () => void;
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

export default function Login({ onSuccess, onSignUp }: Props) {
  const { signIn } = useAuth();
  const [serverError, setServerError] = useState<string | null>(null);

  const form = useForm({
    defaultValues: { email: "", password: "" },
    validators: { onSubmit: loginSchema },
    onSubmit: async ({ value }) => {
      setServerError(null);
      const { error } = await signIn(value);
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
                <BotMessageSquareIcon className="size-6" />
              </div>
              <h1 className="text-xl font-bold">欢迎使用 VoiceAgent</h1>
              <FieldDescription>
                还没有账号？{" "}
                <button
                  type="button"
                  onClick={onSignUp}
                  className="underline underline-offset-4 hover:text-primary"
                >
                  立即注册
                </button>
              </FieldDescription>
            </div>

            {/* Server error */}
            {serverError && (
              <p className="text-center text-sm text-destructive">
                {serverError}
              </p>
            )}

            {/* Email field */}
            <form.Field name="email">
              {(field) => {
                const isInvalid =
                  field.state.meta.isTouched && !field.state.meta.isValid;
                return (
                  <Field data-invalid={isInvalid}>
                    <FieldLabel htmlFor={field.name}>邮箱</FieldLabel>
                    <Input
                      id={field.name}
                      name={field.name}
                      type="email"
                      autoComplete="email"
                      placeholder="you@example.com"
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={(e) => field.handleChange(e.target.value)}
                      aria-invalid={isInvalid}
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

            {/* Password field */}
            <form.Field name="password">
              {(field) => {
                const isInvalid =
                  field.state.meta.isTouched && !field.state.meta.isValid;
                return (
                  <Field data-invalid={isInvalid}>
                    <FieldLabel htmlFor={field.name}>密码</FieldLabel>
                    <Input
                      id={field.name}
                      name={field.name}
                      type="password"
                      autoComplete="current-password"
                      placeholder="••••••••"
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={(e) => field.handleChange(e.target.value)}
                      aria-invalid={isInvalid}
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
                    登录
                  </Button>
                )}
              </form.Subscribe>
            </Field>
          </FieldGroup>
        </form>
      </div>
    </div>
  );
}
