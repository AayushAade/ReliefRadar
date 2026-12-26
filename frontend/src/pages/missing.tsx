import { Link, useRouteError } from "react-router";
import { Mark } from "@/components/ui/logo";

function Card({ title, text, reload }: { title: string; text: string; reload?: boolean }) {
  return (
    <main className="grid min-h-dvh place-items-center p-6 text-center">
      <div className="max-w-[42ch]">
        <Mark className="mx-auto mb-5 h-10 w-20" />
        <h1 className="text-2xl font-[650] tracking-[-0.02em]">{title}</h1>
        <p className="mt-2 text-sm text-ink2">{text}</p>
        <div className="mt-6 flex justify-center gap-2">
          {reload && (
            <button type="button" onClick={() => location.reload()} className="press h-11 rounded-control bg-[#1d6fc7] px-5 text-sm font-semibold text-white">
              Reload
            </button>
          )}
          <Link to="/dashboard" className="press grid h-11 place-items-center rounded-control border border-line bg-panel2 px-5 text-sm font-semibold hover:bg-hover">
            Go to the dashboard
          </Link>
        </div>
      </div>
    </main>
  );
}

export const Missing = () => <Card title="This page does not exist" text="The address may be mistyped, or the page may have moved." />;

export function Broken() {
  const error = useRouteError();
  console.error(error);
  return <Card title="This page stopped working" text="Nothing on the board was lost. Reload to carry on." reload />;
}
