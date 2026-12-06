import { ChevronLeft } from "./icons";
import { Button } from "./primitives/button";

/** Encabezado de un flujo en pasos: "Paso 2 de 5 · ¿Qué día?" con "Volver" (etapa 4, 4.7). */
export function StepHeader({
  step,
  total,
  title,
  onBack,
}: {
  step: number;
  total: number;
  title: string;
  onBack?: () => void;
}) {
  return (
    <div className="flex flex-col gap-1">
      {onBack ? (
        <div>
          <Button variant="ghost" className="-ml-3" onClick={onBack}>
            <ChevronLeft className="size-5" aria-hidden /> Volver
          </Button>
        </div>
      ) : null}
      <p className="text-sm font-medium text-muted-foreground">
        Paso {step} de {total}
      </p>
      <h2 className="text-2xl font-bold">{title}</h2>
    </div>
  );
}
