# Manual de Usuarios de SAMI

> **Iglesia Río de Vida (Río II)** — Guía práctica para Servidores, Líderes de Ministerio, Pastores, Administradores y Super-Admin (**SAMI `v1.7.0 · "Ecosistema"`**).

Bienvenido a **SAMI** (*Software de Administración de Miembros para Iglesias*). Esta guía te explica paso a paso cómo usar cada sección según tu rol, con consejos prácticos para el día a día de la congregación.

---

## 1. Primer Ingreso y Creación de Cuenta

### ¿Cómo entrar por primera vez?
Podés ingresar de tres maneras desde la pantalla de inicio de sesión (`/login`):
1. **Con tu cuenta de Google:** Tocá **"Continuar con Google"** y elegí tu correo.
2. **Creando una cuenta con tu correo:** Tocá **"Crear cuenta"**, escribí tu email, recibí el **código de 6 dígitos** en tu casilla, ingresalo y elegí tu contraseña.
3. **Con credenciales creadas por un Administrador:** Ingresá tu correo y contraseña y tocá **"Ingresar"**.

### Modo Tutorial vs. Iglesia Real
- Si creaste tu cuenta por tu cuenta y todavía no aceptaste una invitación, vas a ver un aviso superior de **Modo Tutorial / Demostración**. Ahí podés recorrer todo SAMI con datos de ejemplo sin riesgo de tocar información real.
- Cuando un **Pastor o Administrador** te envíe una invitación, ingresá el enlace o código de invitación para vincularte a **Iglesia Río de Vida** con tu rol real.

---

## 2. Qué Puede Ver y Hacer Cada Rol

| Sección | Servidor | Líder de Ministerio | Pastor / Administrador |
| :--- | :---: | :---: | :---: |
| **Inicio (Dashboard)** | Accesos rápidos y cumpleaños | Cumpleaños, seguimientos y tus ministerios | Vista congregacional completa |
| **Recepción rápida (`+ Nuevo`)** | Sí (Visitantes) | Sí (Visitantes y Miembros) | Sí (Visitantes y Miembros) |
| **Personas (Directorio)** | Consulta básica y alta | Directorio, edición, promoción e importación | Completo + borrado auditado |
| **Familias** | No | No | Sí (consulta y gestión de vínculos) |
| **Ministerios y Portales** | Vista básica | Tus ministerios asignados | Todos los ministerios y creación |
| **Agenda y Reuniones** | Calendario público | Calendario + reuniones de tus ministerios | Calendario general + todos los ministerios |
| **Reportes y Exportación** | No | Solo de tus ministerios | Congregación completa + filtro por ministerio |
| **Consejería (RN-06)** | Solo si le comparten una nota | Solo si le comparten una nota | Solo Ancianos/Pastores habilitados (o notas compartidas) |
| **Usuarios y Permisos** | No | No | Sí (invitaciones, roles, claves y vistas) |
| **Configuración** | Sí (tu tema, logo y PWA) | Sí (tu tema, logo y PWA) | Sí (tu tema, logo y PWA) |

---

## 3. Guía Paso a Paso por Módulo

### 3.1 Recepción Rápida (Servidores, Líderes y Pastores)
Ideal para domingos o eventos cuando recibís personas nuevas:
1. Tocá el botón **`+ Nuevo Visitante`** en la barra superior (o el botón flotante **`+ Nuevo`** abajo a la derecha).
2. Completá **Nombre** y **Apellido**.
3. El **teléfono celular es opcional** (podés dejarlo vacío para niños, adolescentes o personas sin celular). Si lo ingresás, SAMI lo formatea automáticamente.
4. Si ya había venido antes con ese teléfono, SAMI te avisa con alegría y suma la nueva visita sin duplicar su ficha.
5. Si sos Líder o Pastor y estás cargando a alguien que ya es miembro de la iglesia, elegí **`Registrar Miembro Bautizado`** desde el botón **`+ Nuevo`**: podés dejar vacías la fecha de bautismo, la iglesia de bautismo y la primera visita si no se recuerdan.

### 3.2 Buscador Instantáneo (`Ctrl + K`)
Desde cualquier pantalla:
- Presioná **`Ctrl + K`** (o **`Cmd + K`** en Mac), o tocá la barra **`Buscar...`** arriba a la derecha.
- Escribí parte de un nombre, apellido, teléfono o ministerio — funciona aunque no pongas tildes o escribas una letra mal.

### 3.3 Directorio de Personas (`/personas`) y Ficha Individual (`/personas/[id]`)
- **Filtrar y ordenar:** Podés filtrar por situación congregacional, sexo, rango de edad y participación en ministerios. Tocá los encabezados de la tabla (con las flechitas) para ordenar alfabéticamente o por fecha. Al entrar a una ficha y volver atrás, SAMI **recuerda automáticamente tu búsqueda, filtros, orden, página y posición de scroll** sin recargas bruscas.
- **Editar datos:** Dentro de la ficha de una persona, tocá **"Editar datos"** para actualizar teléfono, correo, fecha de nacimiento, sexo, estado civil, primera visita o fecha de bautismo.
- **Avanzar etapa o Promover a Miembro Bautizado:** Desde la ficha podés registrar avances de etapa o promover directamente a `Miembro Bautizado` dejando una breve nota pastoral.
- **Vínculos familiares:** Podés vincular a la persona con su grupo familiar indicando si es `Padre`, `Madre`, `Esposo`, `Esposa`, `Hijo` o `Integrante`.
- **Eliminar registro por error (solo Administradores):** Si una persona se cargó por error, podés eliminarla ingresando obligatoriamente el motivo de la eliminación.

### 3.4 Importación Masiva desde Google Forms / Excel / CSV
Pensada para cargar listas de inscripciones (campamentos, adolescentes, encuentros, formularios de Google) sin tener que armar un formato especial:
1. Desde **Google Sheets** (vinculado a tu Google Form), descargá la planilla como **Excel (`.xlsx`)** o **CSV (`.csv`)**.
2. En SAMI, entrá a **Personas → "Importar Excel / CSV"** (o entrá directo al **Portal de tu Ministerio → "Importar Excel"** si querés que queden sumados automáticamente a ese ministerio).
3. **Paso 1:** Subí tu archivo (también podés descargar una plantilla de ejemplo si querés).
4. **Paso 2:** Revisá el mapeo automático de columnas. SAMI reconoce columnas combinadas como *"Nombre y Apellido"*, fechas argentinas `DD/MM/YYYY` y marcas temporales de Google Forms. Elegí:
   - Situación por defecto de las personas nuevas.
   - Qué hacer si ya existen (*Omitir* o *Completar solo datos faltantes*).
   - Si querés sumarlos directamente a un **Ministerio** y con qué rol (por ej. *Asistente del Ministerio* para niños o adolescentes).
5. **Paso 3:** Revisá la vista previa, destildá cualquier fila que no quieras cargar y tocá **"Confirmar importación"**.
6. **Paso 4:** Verás el resumen exacto de creados, actualizados y omitidos.

### 3.5 Ministerios, Equipos y Portales (`/ministerios` y `/ministerios/[id]`)
Cada ministerio cuenta con **3 niveles de participación**:
- **Titulares / Líderes:** Pueden ser varios por ministerio. Requieren ser Miembro Bautizado o Líder Activo.
- **Servidores / Colaboradores:** Quienes sirven en el equipo. Requieren bautismo (en áreas de apoyo no sensibles, un Pastor/Administrador puede autorizar una excepción con justificación).
- **Asistentes del Ministerio:** Las personas a las que sirve el ministerio (por ej. adolescentes o niños que asisten). **No requieren bautismo.**

**Cómo organizar equipos:**
- Arrastrá personas desde la columna *Disponibles* hacia la tarjeta del ministerio, o usá el botón **`+ Asignar`** / **`Sumar varios`** (con filtros por edad, sexo y estado). Quienes ya pertenecen al ministerio se ocultan de la lista de disponibles para evitar confusiones.
- Tocá **`Abrir portal`** en cualquier ministerio para ingresar a su espacio propio:
  - Personalizá su **color** y subí su **logo** desde tu computadora o celular.
  - Consultá y gestioná sus integrantes, cronograma de reuniones y notas de equipo.

### 3.6 Agenda y Reuniones (`/agenda`)
- **Cronogramas fijos:** Podés programar actividades semanales (ej. *Adolescentes: todos los viernes 21:00*) o mensuales (ej. *Matrimonios: 3er viernes de cada mes*), e incluso múltiples horarios para un mismo ministerio (ej. *Música: ensayos martes y servicio domingos*).
- **Reuniones Generales:** Los administradores cargan las reuniones generales (ej. *Reunión General Domingos 10:00*, *Estudio y Oración Miércoles*) y los ministerios de servicio (Música, Ujieres, Multimedia) pueden **suscribirse** para cubrir ese servicio.
- **Excepciones y reprogramaciones:** Podés mover una fecha puntual, suspender actividades por un evento especial (ej. fin de semana aniversario) o agregar/editar/eliminar notas de cada reunión de equipo.
- **Horarios de cierre y auto-finalización:** Las reuniones, horarios fijos y células aceptan **hora de fin opcional** (`CleanTimePicker`). Cuando una reunión supera su horario de cierre (o 2 horas por defecto), pasa visualmente a estado **Finalizada** (atenuada) y sigue pudiendo **reprogramarse** desde el botón de estado con un aviso contextual.

### 3.6.1 Portal de Biblioteca General (`/biblioteca`)
- Reuní en un solo lugar los materiales **públicos de la iglesia** y los **recursos privados de tus ministerios** (sin duplicar archivos).
- Explorá por **Estantes** (categorías con lomo editorial y colecciones por serie) o en vista **Lista**, filtrando por alcance (`Todo`, `Público`, `Mis ministerios`), ministerio, categoría o buscador.
- Si sos líder o administrador, podés **publicar un recurso en la Biblioteca General**, restringirlo a **Solo líderes** o asignarlo/quitarlo de otros ministerios que gestiones.

### 3.7 Bandeja de Seguimiento y Suscripciones
- Cada líder ve las personas nuevas o a las que está **suscripto para hacer seguimiento**, evitando que todos vean o contacten a la misma persona por duplicado.
- Desde cada tarjeta podés tocar **Llamar** o **WhatsApp** (si tiene teléfono cargado) y luego **Registrar Contacto** con una breve nota operativa.

### 3.8 Consejería Confidencial (`/consejeria`) — Solo Ancianos/Pastores
- Tus notas de consejería se **cifran automáticamente**; nadie más en la iglesia (ni siquiera otros administradores técnicos) puede leerlas.
- Si necesitás trabajar un caso junto a otro líder o pastor, usá el panel **Control de Acceso** dentro de tu nota para compartirla indicando el motivo, y revocá el acceso en un clic cuando corresponda.
- Si otro pastor compartió una nota con vos, la verás en la pestaña **Compartidas conmigo** (en modo solo lectura).

### 3.9 Reportes y Exportación (`/reportes`)
- Consultá la consolidación de membresía, distribución por etapa, evolución mensual, distribución por edades y la **comparativa de Líderes/Colaboradores vs. Asistentes** por ministerio (incluyendo el promedio de asistentes acompañados por cada líder).
- Descargá en 1 clic:
  - **PDF visual de la pantalla** (con los gráficos y estética exacta del portal).
  - **PDF oficiales** (Nómina por ministerio separada con su color y logo, Cumpleaños del mes, Directorio).
  - **CSV para Excel**.

### 3.10 Administración de Usuarios (`/usuarios` — Solo Pastores/Administradores)
- **Invitar usuarios** por correo eligiendo su rol.
- **Editar rol, activar/desactivar cuenta** o **resetear contraseña**.
- **Asignar vistas personalizadas de ministerios:** por ejemplo, otorgarle a un diácono permiso para supervisar el portal de un ministerio específico o de todos.

### 3.11 Configuración Personal, App Instalable y Navegación Mobile (`/configuracion`)
- **Tu apariencia es solo tuya:** Elegí entre los temas visuales (*Clásico*, *Turquesa*, *Monocromo*, *Oscuro*, *Petróleo Noche*, *Navidad* o *Personalizado*) y el logo de tu barra lateral y login (logo por defecto: **`Escudo Circular Petróleo`**).
- **Navegación mobile nativa (`< 768px`):**
  - **Arrastre lateral 1:1 (`SwipeableTabPager`):** deslizá el dedo a izquierda o derecha para cambiar de pestaña en *Ministerios*, *Ficha de Persona*, *Consejería* y *Ayuda*.
  - **Menú lateral derecho (`UnifiedSideMenu`):** abrilo desde el ícono de menú o deslizando desde el **borde derecho** de la pantalla.
  - **Actualizar deslizando (`PullToRefresh`):** en la parte superior de las listas, tirá hacia abajo para refrescar datos.
- **Instalar SAMI como App (PWA):** Tocá **"Instalar aplicación en este dispositivo"** para tener SAMI en tu escritorio o pantalla de inicio como app nativa (con soporte de tema oscuro corregido en iOS Safari).

### 3.12 Nuevas Herramientas en Ficha de Persona, Ministerios y SAAC (`v1.7.0`)
- **Modal `Editar datos personales` en 3 pestañas:** organizado en secciones limpias incluyendo **DNI**, **Domicilio**, **Padre / Madre / Tutor** y **Teléfono de emergencia**.
- **Participación en Eventos y Campamentos:** pestaña propia dentro de la Ficha de Persona con buscador, filtros por rol/año y paginación.
- **Seguimientos privados bajo demanda:** los seguimientos y notas sensibles permanecen ocultos hasta tocar explícitamente para revelarlos, evitando exposiciones accidentales en pantallas compartidas.
- **Cronogramas agrupados en Ministerios:** visualizá y editá los horarios recurrentes de cada ministerio de forma compacta y ordenada.
- **Abrir SAAC (Campamentos):** desde el menú lateral (**SSO**) o el botón al pie del Login mobile, accedés a **SAAC** en una pestaña independiente sin cerrar ni reemplazar SAMI.
- **Auditoría y Rollback (`Super-Admin`):** en `/admin/auditoria`, únicamente los usuarios con `esSuperAdmin = true` pueden revertir eventos marcados como reversibles ingresando un motivo obligatorio (nunca afecta datos confidenciales RN-06).
