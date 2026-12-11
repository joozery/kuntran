"use client";

import * as React from "react";
import { AlertDialog } from "radix-ui";
import { CircleCheck, CircleHelp, CircleX, TriangleAlert, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/* ---------- Types ---------- */

export type ConfirmOptions = {
  title: string;
  description?: React.ReactNode;
  confirmText?: string;
  cancelText?: string;
  /** "danger" = ปุ่มสีแดง ใช้กับการลบ/การกระทำที่ย้อนกลับไม่ได้ */
  variant?: "default" | "danger";
};

export type NoticeOptions = {
  title: string;
  description?: React.ReactNode;
  buttonText?: string;
};

type ModalState =
  | { kind: "confirm"; options: ConfirmOptions }
  | { kind: "success" | "error"; options: NoticeOptions };

type ModalApi = {
  /** ถามยืนยัน — resolve เป็น true เมื่อกดยืนยัน, false เมื่อยกเลิก/กด Esc */
  confirm: (options: ConfirmOptions) => Promise<boolean>;
  /** แจ้งว่าสำเร็จ — resolve เมื่อผู้ใช้กดปิด */
  success: (options: NoticeOptions | string) => Promise<void>;
  /** แจ้งว่าล้มเหลว — resolve เมื่อผู้ใช้กดปิด */
  error: (options: NoticeOptions | string) => Promise<void>;
};

const ModalContext = React.createContext<ModalApi | null>(null);

/**
 * เรียก modal จากที่ไหนก็ได้ (ใน Client Component):
 *
 *   const modal = useModal();
 *   if (await modal.confirm({ title: "ลบรายการนี้?", variant: "danger" })) {
 *     await modal.success("ลบเรียบร้อย");
 *   }
 */
export function useModal() {
  const ctx = React.useContext(ModalContext);
  if (!ctx) throw new Error("useModal ต้องใช้ภายใน <ModalProvider>");
  return ctx;
}

/* ---------- Look & feel ของแต่ละแบบ ---------- */

const look: Record<string, { icon: LucideIcon; circle: string }> = {
  confirm: { icon: CircleHelp, circle: "bg-brand-soft text-ink" },
  danger: { icon: TriangleAlert, circle: "bg-red-50 text-red-600" },
  success: { icon: CircleCheck, circle: "bg-brand-soft text-emerald-700" },
  error: { icon: CircleX, circle: "bg-red-50 text-red-600" },
};

const toNotice = (o: NoticeOptions | string): NoticeOptions => (typeof o === "string" ? { title: o } : o);

/* ---------- Provider ---------- */

export function ModalProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = React.useState<ModalState | null>(null);
  const [open, setOpen] = React.useState(false);
  const resolver = React.useRef<((value: boolean) => void) | null>(null);

  const show = React.useCallback((next: ModalState) => {
    resolver.current?.(false); // ถ้ามี modal ค้างอยู่ ให้ถือว่าถูกยกเลิก
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve;
      setState(next);
      setOpen(true);
    });
  }, []);

  const close = React.useCallback((result: boolean) => {
    setOpen(false);
    resolver.current?.(result);
    resolver.current = null;
  }, []);

  const api = React.useMemo<ModalApi>(
    () => ({
      confirm: (options) => show({ kind: "confirm", options }),
      success: async (o) => void (await show({ kind: "success", options: toNotice(o) })),
      error: async (o) => void (await show({ kind: "error", options: toNotice(o) })),
    }),
    [show],
  );

  const danger = state?.kind === "confirm" && state.options.variant === "danger";
  const { icon: Icon, circle } = look[state ? (danger ? "danger" : state.kind) : "confirm"];

  return (
    <ModalContext.Provider value={api}>
      {children}
      <AlertDialog.Root open={open} onOpenChange={(o) => !o && close(false)}>
        <AlertDialog.Portal>
          <AlertDialog.Overlay className="fixed inset-0 z-[60] bg-ink/50 backdrop-blur-sm data-[state=open]:animate-[overlay-in_160ms_ease-out]" />
          <AlertDialog.Content className="fixed left-1/2 top-1/2 z-[60] w-[92vw] max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-white px-8 py-6 text-center shadow-xl outline-none data-[state=open]:animate-[modal-in_160ms_ease-out]">
            <div className={cn("mx-auto grid size-12 place-items-center rounded-full", circle)}>
              <Icon className="size-6" />
            </div>
            <AlertDialog.Title className="mt-3 text-lg font-bold">{state?.options.title}</AlertDialog.Title>
            <AlertDialog.Description className={cn("mt-1.5 text-sm text-muted", !state?.options.description && "sr-only")}>
              {state?.options.description ?? state?.options.title}
            </AlertDialog.Description>

            {state?.kind === "confirm" ? (
              <div className="mt-5 flex justify-center gap-3">
                <AlertDialog.Cancel asChild>
                  <Button variant="outline" className="flex-1 sm:w-40 sm:flex-none">{state.options.cancelText ?? "ยกเลิก"}</Button>
                </AlertDialog.Cancel>
                <AlertDialog.Action asChild>
                  <Button
                    className={cn("flex-1 sm:w-40 sm:flex-none", danger && "bg-red-600 text-white hover:bg-red-700")}
                    onClick={() => close(true)}
                  >
                    {state.options.confirmText ?? "ยืนยัน"}
                  </Button>
                </AlertDialog.Action>
              </div>
            ) : (
              <AlertDialog.Action asChild>
                <Button
                  variant={state?.kind === "error" ? "dark" : "default"}
                  className="mt-5 min-w-40"
                  onClick={() => close(true)}
                >
                  {state?.options && "buttonText" in state.options && state.options.buttonText ? state.options.buttonText : "ตกลง"}
                </Button>
              </AlertDialog.Action>
            )}
          </AlertDialog.Content>
        </AlertDialog.Portal>
      </AlertDialog.Root>
    </ModalContext.Provider>
  );
}
