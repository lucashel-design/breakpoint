"use client";

export type ProjectTarget =
  | { kind: "standalone" }
  | { kind: "existing"; projectId: string }
  | { kind: "new"; name: string };

type Props = {
  projects: { id: string; name: string }[];
  value: ProjectTarget;
  onChange: (value: ProjectTarget) => void;
  disabled?: boolean;
};

const NEW = "__new__";
const STANDALONE = "__standalone__";

/** "Save in project": standalone, an existing project, or a new one (ADR 010). */
export function ProjectChoice({ projects, value, onChange, disabled }: Props) {
  const selected =
    value.kind === "existing" ? value.projectId : value.kind === "new" ? NEW : STANDALONE;

  return (
    <div className="flex flex-col gap-3">
      <label htmlFor="project" className="hud text-muted">
        Save in project
      </label>
      <select
        id="project"
        value={selected}
        disabled={disabled}
        onChange={(e) => {
          const v = e.target.value;
          if (v === STANDALONE) onChange({ kind: "standalone" });
          else if (v === NEW) onChange({ kind: "new", name: "" });
          else onChange({ kind: "existing", projectId: v });
        }}
        className="glow-edge bg-panel px-4 py-3 text-text"
      >
        <option value={STANDALONE}>None: standalone analysis</option>
        {projects.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
        <option value={NEW}>+ New project…</option>
      </select>
      {value.kind === "new" && (
        <input
          aria-label="New project name"
          placeholder="Project name, e.g. Portfolio"
          maxLength={80}
          autoFocus
          value={value.name}
          disabled={disabled}
          onChange={(e) => onChange({ kind: "new", name: e.target.value })}
          className="glow-edge bg-panel px-4 py-3 text-text placeholder:text-muted"
        />
      )}
    </div>
  );
}
