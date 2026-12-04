import { projects } from "@/lib/projects";

const modes = { demo: "Demo data", worst: "Worst case", empty: "Empty", one: "One", many: "1,000" };

export function getPreviewProjects(mode: string) {
  switch (mode) {
    case "empty":
      return [];
    case "one":
      return projects.slice(0, 1);
    case "many":
      return Array.from({ length: 1_000 }, (_, i) => {
        const project = projects[i % projects.length];

        return { ...project, id: `${project.id}-${i}` };
      });
    case "worst":
      return [
        {
          ...projects[0],
          name: "OpenTelemetryCollectorContrib",
          href: "https://observability.platform-engineering.northwind.example.com",
          role: "Senior Product Design Engineer, Platform Infrastructure",
          tags: ["OpenTelemetryCollector", "Distributed tracing", "Infrastructure as code"],
        },
        { ...projects[1], name: "Q", href: null, tags: [] },
        { ...projects[2], name: "開発者ツール", period: "Інструменти розробника" },
      ];
    default:
      return projects;
  }
}

export function PreviewControls({ selected }: { selected: string }) {
  return (
    <nav
      aria-label="Project fixtures"
      className="fixed inset-x-0 bottom-2 z-50 mx-auto flex w-fit max-w-full flex-wrap justify-center rounded-lg border bg-background p-1 text-xs"
    >
      {Object.entries(modes).map(([value, label]) => (
        <a
          key={value}
          href={`?data=${value}`}
          aria-current={selected === value ? "page" : undefined}
          className="rounded px-2 py-2 aria-[current=page]:bg-muted"
        >
          {label}
        </a>
      ))}
    </nav>
  );
}
