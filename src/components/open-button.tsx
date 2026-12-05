import { enterAsGuest } from "@/app/actions";
export function OpenButton({ className, children }: { className: string; children: React.ReactNode }) {
  return <form action={enterAsGuest}><button className={className}>{children}</button></form>;
}
