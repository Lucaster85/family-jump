// Las páginas de la cuenta del cliente van en una columna centrada, bajo el marco de la web.
export default function AccountLayout({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-4 py-6">{children}</div>;
}
