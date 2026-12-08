import Link from "next/link";

/** Un aviso que queda a la vista, con adónde ir para resolverlo. */
export function WarningLink({ text, href, label }: { text: string; href: string; label: string }) {
  return (
    <div
      role="status"
      className="flex flex-col gap-1 rounded-ui border-2 border-orange-500 bg-orange-50 p-3 text-orange-900"
    >
      <p className="font-medium">{text}</p>
      <Link href={href} className="font-semibold underline">
        {label}
      </Link>
    </div>
  );
}
