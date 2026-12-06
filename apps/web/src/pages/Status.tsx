import { Link } from "react-router-dom";

const Msg = ({ code, title, text }: { code: string; title: string; text: string }) => (
  <div className="grid min-h-[60vh] place-items-center px-4 text-center">
    <div>
      <p className="text-6xl font-semibold text-primary">{code}</p>
      <h1 className="mt-3 text-2xl font-semibold tracking-tight">{title}</h1>
      <p className="mt-2 text-muted-foreground">{text}</p>
      <Link to="/" className="mt-6 inline-flex h-10 items-center rounded-lg bg-primary px-5 text-sm font-medium text-primary-foreground">Go home</Link>
    </div>
  </div>
);
export const NotFound = () => <Msg code="404" title="Page not found" text="The page you requested doesn't exist." />;
export const Unauthorized = () => <Msg code="403" title="No access" text="You don't have permission to view this page." />;
