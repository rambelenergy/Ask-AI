import type { ReactNode } from "react";

type CmsFieldProps = {
  label: string;
  children: ReactNode;
  hint?: string;
  error?: string;
  required?: boolean;
  htmlFor?: string;
};

export function CmsField({ label, children, hint, error, required, htmlFor }: CmsFieldProps) {
  const labelNode = htmlFor ? (
    <label htmlFor={htmlFor} className="cms-label">
      {label}
      {required && <span className="cms-required" aria-hidden="true">*</span>}
    </label>
  ) : (
    <span className="cms-label">
      {label}
      {required && <span className="cms-required" aria-hidden="true">*</span>}
    </span>
  );

  return (
    <div className="cms-field">
      <div className="mb-1.5 flex min-h-[18px] flex-wrap items-baseline gap-x-2 gap-y-0.5">
        {labelNode}
        {hint && <span className="cms-hint">{hint}</span>}
      </div>
      {children}
      {error && <p className="cms-error" role="alert">{error}</p>}
    </div>
  );
}
