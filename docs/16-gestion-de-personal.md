# Gestión de personal (para una etapa siguiente)

> Registrado el 2026-11-14 a pedido del usuario. **No se entrega ahora** (ni en la entrega 1 ni en la 2) y **no tiene plan ni estimación**: queda anotado para planificarlo más adelante. La sección 1 es lo pedido por el usuario; el resto son **notas de Claude, sin confirmar**.

## 1. Lo pedido por el usuario (decidido)

El sistema va a gestionar también al **personal del local**:

- **Cargar al personal**: la ficha de cada persona que trabaja en el local.
- **Fichaje desde el celular** de cada persona, **teniendo en cuenta la ubicación** para evitar fraude.
- **Liquidación de sueldos.**
- Tiene que soportar **jornalizados** (cobran por día u hora trabajada) y **mensualizados** (sueldo fijo por mes).
- **La liquidación de sueldos va a tener un plan específico y muy meticuloso** (2026-11-14): tiene muchas particularidades y **no se define ni se mete ahora**. Lo que hay en este documento sobre sueldos son solo apuntes para ese plan.

## 2. Preguntas para cuando se planifique

1. **Qué significa "liquidar sueldos".** Hay dos alcances muy distintos:
   - **Calcular lo que hay que pagar**: horas o días trabajados por valor, sueldo mensual, extras, adelantos y descuentos; y registrar el pago.
   - **Emitir el recibo de sueldo legal**: aportes y contribuciones, convenio colectivo, aguinaldo, vacaciones, Libro de Sueldos Digital y declaración mensual a ARCA. Cambia con cada paritaria y cada norma, y hoy normalmente lo hace el estudio contable.
2. **Convenio y reglas:** qué convenio aplica, cómo se pagan horas extra, feriados, francos y trabajo nocturno; tolerancia de llegada tarde; redondeo de minutos.
3. **Turnos planificados:** ¿hay un cronograma (quién trabaja qué día y horario) contra el cual comparar las fichadas, o solo se registran entradas y salidas?
4. **Ausencias y licencias:** vacaciones, enfermedad, permisos, suspensiones.
5. **Cómo se paga:** efectivo desde la caja, transferencia; adelantos de sueldo; con qué frecuencia cobra un jornalizado (día, semana, quincena).
6. **Quién ve qué:** el empleado ve sus fichadas y sus recibos; quién ve los sueldos de los demás.
7. **Quiénes fichan:** todo el personal o solo algunos; si hay personal eventual (animadores de cumpleaños, por ejemplo).

## 3. Apunte de Claude sobre el alcance, para tratar en el plan de sueldos (sin confirmar)

Una opción a evaluar en ese plan: empezar por **fichaje, horas y cálculo de lo que hay que pagar**, con una **exportación para el estudio contable**, y dejar el recibo de sueldo legal fuera de la primera versión. Motivo: el recibo legal es casi un producto aparte, obliga a mantener tablas que cambian varias veces por año y un error ahí tiene consecuencias legales para el cliente. Se decide con el cliente y su contador.

## 4. Notas sobre el fichaje con ubicación

- **La ubicación del celular no es una prueba fuerte.** Se puede falsear con aplicaciones, y dentro de un local techado el error puede ser de decenas de metros. Sirve como una señal más, no como única barrera.
- **Complemento barato y más difícil de engañar:** un **código QR que cambia cada pocos segundos**, mostrado en una pantalla del local; la persona lo escanea para fichar. Prueba que estuvo ahí en ese momento. Se puede combinar con la ubicación.
- **Otra vía ya prevista:** fichar con el **PIN en un dispositivo enrolado** del local (`14`, sección 2.3), para quien no tiene celular o se quedó sin batería.
- **Registrar siempre** la hora del servidor (no la del celular), la ubicación con su precisión y el dispositivo. Una fichada dudosa (lejos del local, precisión mala, dispositivo nuevo) **se marca para que la revise el encargado**, en lugar de bloquearla: bloquear deja a la gente sin poder fichar por un GPS malo.
- La app es web: la ubicación se pide **solo en el momento de fichar**, con el permiso del navegador. No hay seguimiento continuo.
- **Fichadas olvidadas o mal hechas:** las corrige el encargado, con motivo y registro en la auditoría; nunca se editan en silencio.
- **Datos personales:** la ubicación de un empleado es un dato personal. Hay que informarlo y pedir su conformidad. **A validar con el abogado del cliente.**

## 5. Cómo encaja con lo ya planificado

- **`staff_members`** existe desde la entrega 1: es la persona que trabaja en el local, con acceso al sistema **opcional** (`user_id` opcional). Con este módulo se cargan también personas que no usan el sistema interno (limpieza, animadores); les alcanza una cuenta para fichar y ver lo suyo.
- **`locations`** ya guarda las **coordenadas** de la sede: sirven para el radio de fichaje.
- **Permisos** (`15`): se suman permisos propios (ver fichadas, corregirlas, ver sueldos, liquidar). Lo que ve cada empleado se autoriza **por pertenencia**, igual que el portal del cliente.
- **Caja:** los pagos de sueldos y los adelantos en efectivo son movimientos de caja (`cash_movements`); a futuro se relacionan con los gastos (`expenses`).
- **Consumo interno** de empleados (entrega 2, `internal_consumers`): se puede atar a la ficha de la persona.
- Es un **módulo que se prende por instalación**, como el resto; el núcleo no lo asume.
- **Tablas tentativas**, solo para dimensionar (no es diseño): condiciones de contratación (modalidad `daily` o `monthly`, valor, vigencia), fichadas, turnos planificados, ausencias, períodos de liquidación, liquidaciones con sus conceptos, adelantos.

## 5.b. Referencia: conmomet

conmomet (otro sistema propio, **solo lectura**, sin copiar código) ya tiene liquidaciones de jornalizados y mensualizados, préstamos con descuento en la liquidación, vacaciones, aguinaldo y asistencia, con sus planes escritos y sus temas de ayuda. Es el punto de partida de experiencia para el plan de sueldos: qué reglas aparecieron, qué se complicó y qué conviene hacer distinto.

## 6. Qué cuidar desde ahora (no cambia la entrega 1)

1. Que `staff_members` siga siendo **la ficha de la persona**, con el acceso al sistema como algo opcional. Ya está así.
2. **No guardar datos laborales** (CUIL, sueldo, modalidad) en `staff_members`: van en tablas propias de este módulo, con su permiso.
3. Mantener las coordenadas en `locations`. Ya están.
