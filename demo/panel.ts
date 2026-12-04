import { createSchedule } from "../src/admin.ts";
import type { Db } from "../src/db.ts";

const origin = "https://demo.invalid";

export function createPanel(
  db: Db,
  host: HTMLElement,
  run: (action: () => Promise<void>) => void,
  onChange: () => Promise<void>,
  onCancelledBySalon: (id: number) => Promise<void>,
) {
  const app = createSchedule({ db, onCancelledBySalon });
  const root = host.attachShadow({ mode: "open" });
  let current = "/";
  let language = "en";

  function request(path: string, params?: URLSearchParams) {
    return app.fetch(new Request(new URL(path, origin), {
      method: params ? "POST" : "GET",
      headers: { "accept-language": language },
      body: params,
    }));
  }

  async function show(path = current) {
    const response = await request(path);
    if (!response.ok) throw new Error(`Panel returned ${response.status}`);

    const doc = new DOMParser().parseFromString(await response.text(), "text/html");
    const date = doc.querySelector<HTMLInputElement>('.pick input[type="date"]');
    if (!date) throw new Error("The schedule date is missing.");
    date.removeAttribute("onchange");
    date.setAttribute("aria-label", doc.documentElement.lang === "ro" ? "Data programărilor" : "Schedule date");
    doc.querySelector('form[action="/logout"]')?.remove();
    const styles = doc.querySelector("style")!;
    styles.textContent = styles.textContent!.replace(":root", ":host") + panelStyles;
    const previousGrid = root.querySelector(".grid");
    const scrollLeft = previousGrid?.scrollLeft ?? 0;
    const sameDay = root.querySelector<HTMLInputElement>(".pick input")?.value === date.value;
    const scrollTop = sameDay ? previousGrid?.scrollTop ?? 0 : 0;
    root.replaceChildren(styles, ...doc.body.children);
    root.querySelector(".grid")!.scrollTo(scrollLeft, scrollTop);
    host.lang = doc.documentElement.lang;
    current = path;
  }

  root.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) return;
    const href = event.target.closest("a")?.getAttribute("href");
    if (!href?.startsWith("/")) return;
    event.preventDefault();
    run(async () => {
      if (href === "/lang/ro" || href === "/lang/en") {
        language = href.slice(-2);
        await show();
      } else {
        await show(href);
      }
    });
  });

  root.addEventListener("change", (event) => {
    if (event.target instanceof HTMLInputElement && event.target.type === "date" && event.target.value) {
      const day = event.target.value;
      run(() => show(`/?day=${encodeURIComponent(day)}`));
    }
  });

  root.addEventListener("submit", (event) => {
    event.preventDefault();
    const form = event.target;
    if (!(form instanceof HTMLFormElement)) return;
    const path = form.getAttribute("action")!;
    const submitter = (event as SubmitEvent).submitter;
    const params = new URLSearchParams();
    new FormData(form, submitter).forEach((value, key) => params.set(key, String(value)));
    if (form.method === "get") {
      run(() => show(`${path}?${params}`));
      return;
    }
    run(async () => {
      const response = await request(path, params);
      const redirect = response.headers.get("location");
      if (!redirect || new URL(redirect, origin).pathname !== "/") throw new Error("The panel could not save the change.");
      await show(redirect);
      await onChange();
    });
  });

  return {
    start: () => show(),
    async showDay(day: string, bookingId?: number) {
      await show(`/?day=${encodeURIComponent(day)}`);
      if (bookingId === undefined) return;
      const grid = root.querySelector(".grid")!;
      const visit = root.querySelector(`form[action="/bookings/${bookingId}/status"]`)?.closest(".visit");
      if (!visit) return;
      const viewport = grid.getBoundingClientRect();
      const bounds = visit.getBoundingClientRect();
      if (bounds.top < viewport.top || bounds.bottom > viewport.bottom) {
        grid.scrollTop += bounds.top - viewport.top - grid.clientHeight / 3;
      }
      if (bounds.left < viewport.left || bounds.right > viewport.right) {
        grid.scrollLeft += bounds.left - viewport.left - 16;
      }
    },
  };
}

const panelStyles = `
  :host { display:grid; grid-template-rows:auto minmax(0,1fr) auto; color:var(--ink); font:14px/1.45 system-ui,sans-serif; }
  .bar { position:static; padding:0.7rem 1rem; gap:0.4rem; }
  .sum { gap:0.65rem; font-size:0.8rem; }
  .ghost { font-size:0.8rem; text-decoration:none; padding:0.3rem; }
  .grid { overflow:auto; padding-inline:0.8rem; grid-template-columns:2.6rem repeat(var(--cols),minmax(9rem,1fr)); gap:0 0.45rem; }
  .col h2 { line-height:1; }
  .col h2 small { display:block; margin-top:0.25rem; font-size:0.7rem; }
  .visit, .block { font-size:0.75rem; }
  .addblock { margin:0; padding:0.75rem 1rem; background:var(--card); border-top:1px solid var(--line); }
  .addblock h3 { width:100%; }
  .addblock input[name="note"] { width:9rem; }
`;
