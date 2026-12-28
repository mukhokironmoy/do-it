import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { rpc, type Item } from "./api";
import {
  newBlock,
  type Block,
  type PlannerState,
  type Template,
} from "./planner";

export function usePlanner(date?: string, ensure = false) {
  const client = useQueryClient();
  const afterSave = useRef<(() => void) | undefined>(undefined);
  const query = useQuery({
    queryKey: ["planner", date ?? "today", ensure],
    queryFn: () =>
      rpc<PlannerState>("planner", {
        input: { action: ensure ? "ensure" : "read", date },
      }),
    retry: 1,
    refetchInterval: ensure ? 30_000 : false,
  });
  const mutation = useMutation({
    mutationFn: (input: Record<string, unknown>) =>
      rpc<PlannerState>("planner", { input }),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ["planner"] });
      afterSave.current?.();
      afterSave.current = undefined;
    },
  });
  function change(input: Record<string, unknown>, done?: () => void) {
    if (!query.data || mutation.isPending || mutation.isError) return;
    afterSave.current = done;
    mutation.mutate({
      ...input,
      date: date ?? query.data.today,
      revision: query.data.revision,
      request_id: crypto.randomUUID(),
    });
  }
  return { query, mutation, change };
}
export type Planner = ReturnType<typeof usePlanner>;

export function PlannerError({ planner }: { planner: Planner }) {
  const { query, mutation } = planner;
  return (
    <>
      {query.isError && (
        <p role="alert">
          Planner could not load.{" "}
          <button onClick={() => query.refetch()}>Retry planner</button>
        </p>
      )}
      {mutation.isError && (
        <p role="alert">
          Save unconfirmed. Your input is retained. {mutation.error.message}{" "}
          <button onClick={() => mutation.mutate(mutation.variables!)}>
            Retry planner save
          </button>{" "}
          <button
            onClick={async () => {
              await query.refetch();
              mutation.reset();
            }}
          >
            Reload planner revision
          </button>
        </p>
      )}
    </>
  );
}

export function ListMapping({
  list,
  state,
  change,
  disabled = false,
}: {
  list: Item;
  state: PlannerState;
  change: Planner["change"];
  disabled?: boolean;
}) {
  return (
    <label>
      Category for {list.title}
      <select
        disabled={disabled}
        aria-label={"Category for " + list.title}
        value={
          state.mappings.find((m) => m.list_id === list.id)?.category ?? ""
        }
        onChange={(e) =>
          change({
            action: "map",
            list_id: list.id,
            category: e.target.value || null,
          })
        }
      >
        <option value="">Unmapped</option>
        {state.categories.map((c) => (
          <option key={c.id} value={c.id}>
            {c.title}
          </option>
        ))}
      </select>
    </label>
  );
}

export function BlockEditor({
  blocks,
  setBlocks,
  state,
  items,
  blank,
}: {
  blocks: Block[];
  setBlocks: (blocks: Block[]) => void;
  state: PlannerState;
  items: Item[];
  blank: boolean;
}) {
  return (
    <div className="grid gap-4">
      {blocks.map((block, index) => {
        const edit = (patch: Partial<Block>) =>
          setBlocks(
            blocks.map((b) => (b.id === block.id ? { ...b, ...patch } : b)),
          );
        const compatible = items.filter(
          (i) =>
            i.kind === "regular" &&
            state.mappings.some(
              (m) => m.list_id === i.id && m.category === block.category,
            ),
        );
        const ordered = [...compatible].sort((a, b) => {
          const position = (id: string) =>
            block.list_order.includes(id)
              ? block.list_order.indexOf(id)
              : Number.MAX_SAFE_INTEGER;
          return position(a.id) - position(b.id);
        });
        return (
          <fieldset key={block.id} className="grid gap-3 border rounded p-3">
            <legend>Block {index + 1}</legend>
            <label>
              Block name
              <input
                required
                maxLength={250}
                value={block.name}
                onChange={(e) => edit({ name: e.target.value })}
              />
            </label>
            <label>
              Block category
              <select
                aria-label="Block category"
                required={!blank}
                value={block.category ?? ""}
                onChange={(e) => edit({ category: e.target.value || null })}
              >
                <option value="">
                  {blank ? "Any List (blank day)" : "Choose category"}
                </option>
                {state.categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Automatic workload target (N)
              <input
                type="number"
                required
                min={0}
                step={1}
                value={block.n}
                onChange={(e) => edit({ n: Number(e.target.value) })}
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <label>
                Start time
                <input
                  type="time"
                  value={block.start}
                  onChange={(e) => edit({ start: e.target.value })}
                />
              </label>
              <label>
                End time
                <input
                  type="time"
                  value={block.end}
                  onChange={(e) => edit({ end: e.target.value })}
                />
              </label>
            </div>
            <p>Times provide context. Manual additions may exceed N.</p>
            <h3>Contributing Lists</h3>
            <p>
              Newly mapped Lists are included by default. Exclude or order them
              here.
            </p>
            {ordered.map((list, listIndex) => (
              <div className="flex flex-wrap items-center gap-2" key={list.id}>
                <label className="flex gap-2">
                  <input
                    type="checkbox"
                    className="w-auto"
                    checked={!block.excluded.includes(list.id)}
                    onChange={(e) =>
                      edit({
                        excluded: e.target.checked
                          ? block.excluded.filter((id) => id !== list.id)
                          : [...block.excluded, list.id],
                      })
                    }
                  />
                  {list.title}
                </label>
                <button
                  type="button"
                  className="secondary"
                  aria-label={"Earlier List " + list.title}
                  disabled={listIndex === 0}
                  onClick={() => {
                    const order = ordered.map((l) => l.id);
                    [order[listIndex - 1], order[listIndex]] = [
                      order[listIndex],
                      order[listIndex - 1],
                    ];
                    edit({ list_order: order });
                  }}
                >
                  Earlier
                </button>
              </div>
            ))}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={index === 0}
                onClick={() => {
                  const next = [...blocks];
                  [next[index - 1], next[index]] = [
                    next[index],
                    next[index - 1],
                  ];
                  setBlocks(next);
                }}
              >
                Earlier Block
              </button>
              <button
                type="button"
                className="secondary"
                onClick={() =>
                  setBlocks(blocks.filter((b) => b.id !== block.id))
                }
              >
                Remove Block
              </button>
            </div>
          </fieldset>
        );
      })}
      <button type="button" onClick={() => setBlocks([...blocks, newBlock()])}>
        Add Block
      </button>
    </div>
  );
}

export function TemplateEditor({
  template,
  planner,
  items,
  close,
}: {
  template: Template;
  planner: Planner;
  items: Item[];
  close: () => void;
}) {
  const [draft, setDraft] = useState(template);
  return (
    <form
      className="panel grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        planner.change({ action: "template", ...draft }, close);
      }}
    >
      <h2>Edit reusable template</h2>
      <fieldset className="grid gap-4" disabled={planner.mutation.isPending}>
        <label>
          Template name
          <input
            required
            maxLength={250}
            value={draft.title}
            onChange={(e) => setDraft({ ...draft, title: e.target.value })}
          />
        </label>
        <BlockEditor
          blocks={draft.blocks}
          setBlocks={(blocks) => setDraft({ ...draft, blocks })}
          state={planner.query.data!}
          items={items}
          blank={false}
        />
        <button>Save template</button>
        <button type="button" className="secondary" onClick={close}>
          Cancel template edit
        </button>
      </fieldset>
    </form>
  );
}

export function TemplateSettings({
  planner,
  items,
}: {
  planner: Planner;
  items: Item[];
}) {
  const state = planner.query.data!;
  const [category, setCategory] = useState("");
  const [editing, setEditing] = useState<Template | null>(null);
  return (
    <details className="panel my-4">
      <summary>Templates and List categories</summary>
      <div className="grid gap-4 mt-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            planner.change(
              { action: "category", id: crypto.randomUUID(), title: category },
              () => setCategory(""),
            );
          }}
        >
          <label>
            New category
            <input
              value={category}
              required
              maxLength={250}
              onChange={(e) => setCategory(e.target.value)}
            />
          </label>
          <button disabled={planner.mutation.isPending}>Create category</button>
        </form>
        {items
          .filter((i) => i.kind === "regular")
          .map((list) => (
            <ListMapping
              key={list.id}
              list={list}
              state={state}
              change={planner.change}
            />
          ))}
        <button
          onClick={() =>
            setEditing({
              id: crypto.randomUUID(),
              title: "New template",
              blocks: [],
            })
          }
        >
          Create template
        </button>
        {state.templates.map((template) => (
          <div key={template.id} className="flex flex-wrap items-center gap-2">
            <span>{template.title}</span>
            <button onClick={() => setEditing(template)}>
              Edit {template.title}
            </button>
            <button
              className="secondary"
              onClick={() => {
                if (
                  window.confirm(
                    "Delete this template and its future assignments? Saved Daily Plans remain unchanged.",
                  )
                )
                  planner.change({
                    action: "delete_template",
                    id: template.id,
                  });
              }}
            >
              Delete {template.title}
            </button>
          </div>
        ))}
        {editing && (
          <TemplateEditor
            key={editing.id}
            template={editing}
            planner={planner}
            items={items}
            close={() => setEditing(null)}
          />
        )}
        <h3>Weekday defaults</h3>
        {[
          "Sunday",
          "Monday",
          "Tuesday",
          "Wednesday",
          "Thursday",
          "Friday",
          "Saturday",
        ].map((name, weekday) => (
          <label key={name}>
            {name}
            <select
              aria-label={name}
              value={
                state.days.find((d) => d.day === "weekday:" + weekday)
                  ?.template_id ?? ""
              }
              onChange={(e) =>
                planner.change({
                  action: "weekday",
                  weekday,
                  template_id: e.target.value || null,
                })
              }
            >
              <TemplateOptions state={state} />
            </select>
          </label>
        ))}
      </div>
    </details>
  );
}

export function TemplateOptions({ state }: { state: PlannerState }) {
  return (
    <>
      <option value="">Blank day</option>
      {state.templates.map((t) => (
        <option key={t.id} value={t.id}>
          {t.title}
        </option>
      ))}
    </>
  );
}
