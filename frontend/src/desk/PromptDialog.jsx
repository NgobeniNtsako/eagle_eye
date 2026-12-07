import { createContext, useCallback, useContext, useRef, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

// In-app replacement for window.prompt / window.confirm. The desktop (Electron) app does not support
// window.prompt at all, so every question the desk asks goes through this dialog instead.
const Ctx = createContext(null);

export function PromptProvider({ children }) {
  const [q, setQ] = useState(null); // { title, message, label, defaultValue, placeholder, type, confirmLabel, danger, confirmOnly }
  const [value, setValue] = useState("");
  const resolver = useRef(null);

  const ask = useCallback((opts) => new Promise((resolve) => {
    resolver.current?.(null); // close any question still open
    resolver.current = resolve;
    setValue(opts.defaultValue || "");
    setQ(opts);
  }), []);

  const finish = (result) => { resolver.current?.(result); resolver.current = null; setQ(null); };
  const submit = (e) => { e.preventDefault(); finish(q.confirmOnly ? true : value); };

  return (
    <Ctx.Provider value={ask}>
      {children}
      <Dialog open={!!q} onOpenChange={(o) => !o && finish(q?.confirmOnly ? false : null)}>
        <DialogContent className="max-w-md" data-testid="prompt-dialog">
          {q && (
            <form onSubmit={submit} className="space-y-4">
              <DialogHeader>
                <DialogTitle className="font-display text-2xl">{q.title}</DialogTitle>
                {q.message && <DialogDescription>{q.message}</DialogDescription>}
              </DialogHeader>
              {!q.confirmOnly && (
                <label className="block">
                  {q.label && <span className="mb-1.5 block font-mono text-[0.6rem] uppercase tracking-[0.2em] text-[#8A847A]">{q.label}</span>}
                  <input autoFocus type={q.type || "text"} value={value} onChange={(e) => setValue(e.target.value)} placeholder={q.placeholder}
                    minLength={q.minLength} data-testid="prompt-input" className="h-11 w-full border border-[#DDD6C9] bg-white px-3 text-sm focus:border-[#121417] focus:outline-none" />
                </label>
              )}
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => finish(q.confirmOnly ? false : null)} data-testid="prompt-cancel" className="border border-[#DDD6C9] px-4 py-2 text-sm">Cancel</button>
                <button type="submit" autoFocus={q.confirmOnly} data-testid="prompt-ok" className={`px-5 py-2 text-sm ${q.danger ? "bg-red-700 text-white" : "bg-[#121417] text-[#F2B705]"}`}>{q.confirmLabel || "OK"}</button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </Ctx.Provider>
  );
}

/** const ask = usePrompt(); const text = await ask({ title, label, defaultValue }); // string, or null if cancelled */
export const usePrompt = () => useContext(Ctx);

/** const confirm = useConfirm(); if (await confirm({ title, message, danger: true })) … */
export const useConfirm = () => {
  const ask = useContext(Ctx);
  return useCallback((opts) => ask({ ...opts, confirmOnly: true }), [ask]);
};
