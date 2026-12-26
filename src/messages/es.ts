const seconds = new Intl.NumberFormat("es", {
  style: "unit",
  unit: "second",
  unitDisplay: "long",
});
const minutes = new Intl.NumberFormat("es", {
  style: "unit",
  unit: "minute",
  unitDisplay: "long",
});

function waitingTime(total: number): string {
  return total < 60
    ? seconds.format(total)
    : minutes.format(Math.ceil(total / 60));
}

export const messages = {
  app: {
    title: "myjcard",
    description: "Repaso espaciado personal con cartas, imágenes y audio.",
  },
  session: {
    signedInAs: (username: string) => `Has entrado como ${username}.`,
    signOut: "Salir",
    signingOut: "Saliendo…",
    signOutKept: "La sesión sigue abierta. Vuelve a intentarlo.",
    signOutRefused:
      "El servidor no aceptó cerrar la sesión. Recarga la página e inténtalo de nuevo.",
    signOutFailed:
      "No se pudo cerrar la sesión. Comprueba tu conexión e inténtalo de nuevo.",
  },
  nav: {
    label: "Principal",
    decks: "Mazos",
    presets: "Preajustes",
  },
  login: {
    title: "Entrar · myjcard",
    heading: "Entrar",
    username: "Usuario",
    password: "Contraseña",
    submit: "Entrar",
    submitting: "Entrando…",
    sentTooEarly:
      "No se pudo entrar porque la página aún no había terminado de cargar. Inténtalo de nuevo.",
    needsJavaScript: "Para entrar, activa JavaScript en el navegador.",
    wrongCredentials: "El usuario o la contraseña no son correctos.",
    rejectedOrigin:
      "El servidor rechazó el acceso desde esta dirección. Abre myjcard en su dirección habitual.",
    invalidInput:
      "El usuario o la contraseña no tienen un formato válido. Revisa que no sean demasiado largos.",
    tooManyAttempts: (retryAfterSeconds: number | undefined) =>
      retryAfterSeconds === undefined
        ? "Demasiados intentos. Espera unos minutos y vuelve a probar."
        : `Demasiados intentos. Vuelve a probar en ${waitingTime(retryAfterSeconds)}.`,
    unavailable:
      "No se pudo conectar con el servidor. Comprueba tu conexión e inténtalo de nuevo.",
  },
  common: {
    cancel: "Cancelar",
    save: "Guardar",
    saving: "Guardando…",
    delete: "Borrar",
    deleting: "Borrando…",
    loading: "Cargando…",
    retry: "Reintentar",
  },
  decks: {
    title: "Mazos · myjcard",
    heading: "Mazos",
    create: "Nuevo mazo",
    empty: "Todavía no tienes mazos. Crea el primero para empezar.",
    actions: "Acciones",
    actionsOf: (name: string) => `Acciones de ${name}`,
    addSubdeck: "Nuevo submazo",
    rename: "Renombrar",
    move: "Mover",
    name: "Nombre",
    nameHelp:
      "De 1 a 100 caracteres. Sin «::» y sin «:» al principio ni al final.",
    invalidName:
      "Escribe de 1 a 100 caracteres, sin «::», sin «:» al principio ni al final y sin caracteres de control.",
    createTitle: "Nuevo mazo",
    createInTitle: (name: string) => `Nuevo submazo de ${name}`,
    createSubmit: "Crear",
    creating: "Creando…",
    renameTitle: (name: string) => `Renombrar ${name}`,
    moveTitle: (name: string) => `Mover ${name}`,
    destination: "Dentro de",
    destinationHelp: "Los submazos se mueven con él. Hasta 10 niveles.",
    firstLevel: "Ninguno (primer nivel)",
    moving: "Moviendo…",
    deleteTitle: (name: string) => `Borrar ${name}`,
    deleteOne: (name: string) => `Se borrará el mazo «${name}».`,
    deleteSubdecks: (count: number) =>
      count === 1
        ? "También se borrará 1 submazo:"
        : `También se borrarán ${count} submazos:`,
    deleteNoSubdecks: "No tiene submazos.",
    deleteCards:
      "No se perderá ninguna nota ni carta: si el mazo o alguno de sus submazos tiene cartas, no se borra nada.",
    changedElsewhere: "El mazo cambió en otra sesión.",
    changedName: (before: string, after: string) =>
      `Nombre: antes «${before}», ahora «${after}».`,
    changedParent: (before: string, after: string) =>
      `Dentro de: antes «${before}», ahora «${after}».`,
    changedPreset: "Ahora usa otro preajuste.",
    gone: (name: string) => `El mazo «${name}» ya no existe.`,
    otherDeck: "otro mazo",
    changedPresetNames: (before: string, after: string) =>
      `Preajuste: antes «${before}», ahora «${after}».`,
    repeat: "Revisa los datos y vuelve a confirmar.",
  },
  deck: {
    title: "Mazo · myjcard",
    path: "Ruta del mazo",
    counters: "Para hoy",
    preset: "Preajuste",
    changePreset: "Cambiar de preajuste",
    savePreset: "Guardar preajuste",
    presetSaved: "Preajuste cambiado.",
    study: "Estudiar",
    studyUnavailable: "El estudio todavía no está disponible.",
  },
  counters: {
    new: "Nuevas",
    learning: "Aprendiendo",
    review: "Repaso",
  },
  presets: {
    title: "Preajustes · myjcard",
    heading: "Preajustes de estudio",
    lead: "Opciones de estudio que comparten los mazos que usan cada preajuste.",
    create: "Nuevo preajuste",
    createTitle: "Nuevo preajuste",
    editTitle: (name: string) => `Editar ${name}`,
    edit: "Editar",
    editOf: (name: string) => `Editar ${name}`,
    deleteOf: (name: string) => `Borrar ${name}`,
    default: "Por defecto",
    defaultStays: "El preajuste por defecto no se puede borrar.",
    summary: (news: number, reviews: number, retention: string) =>
      `Nuevas al día: ${news} · Repasos al día: ${reviews} · Retención: ${retention}`,
    failed: "No se pudieron leer los preajustes.",
    algorithm: "Algoritmo: FSRS.",
    deleteTitle: (name: string) => `Borrar ${name}`,
    deleteWarning: (name: string) =>
      `Se borrará el preajuste «${name}» y sus parámetros. No se puede borrar mientras algún mazo lo use.`,
    gone: "Ese preajuste ya no existe.",
    changedElsewhere: "El preajuste cambió en otra sesión.",
    changedNothingVisible:
      "Se guardó otro cambio sin diferencias en estos campos.",
    changedField: (label: string, before: string, after: string) =>
      `${label}: antes «${before}», ahora «${after}».`,
    keptMine: "Tú también lo cambiaste: se guardará tu valor.",
    repeat: "Revisa los datos y vuelve a guardar.",
    none: "vacío",
    yes: "sí",
    no: "no",
    choices: {
      tag_only: "Solo etiquetar",
      suspend: "Suspender la carta",
      mix: "Mezcladas",
      reviews_first: "Repasos primero",
      new_first: "Nuevas primero",
    },
    fields: {
      name: {
        label: "Nombre",
        help: "De 1 a 100 caracteres.",
        invalid:
          "El nombre debe tener de 1 a 100 caracteres, sin caracteres de control.",
      },
      new_per_day: {
        label: "Cartas nuevas al día",
        help: "De 0 a 9999.",
        invalid: "Escribe un número entero de 0 a 9999.",
      },
      reviews_per_day: {
        label: "Repasos al día",
        help: "De 0 a 9999.",
        invalid: "Escribe un número entero de 0 a 9999.",
      },
      learning_steps: {
        label: "Pasos de aprendizaje",
        help: "De 0 a 10 pasos, de 1 s a 365 d cada uno. Usa s, m, h o d, por ejemplo: 1m 10m.",
        invalid: "Escribe hasta 10 pasos de 1 s a 365 d, como 1m 10m.",
      },
      relearning_steps: {
        label: "Pasos de reaprendizaje",
        help: "De 0 a 10 pasos, de 1 s a 365 d cada uno. Por ejemplo: 10m.",
        invalid: "Escribe hasta 10 pasos de 1 s a 365 d, como 10m.",
      },
      desired_retention: {
        label: "Retención deseada",
        help: "De 0,70 a 0,99. Más alta significa más repasos.",
        invalid: "Escribe un número de 0,70 a 0,99.",
      },
      maximum_interval: {
        label: "Intervalo máximo (días)",
        help: "De 1 a 36500 días.",
        invalid: "Escribe un número entero de 1 a 36500.",
      },
      leech_threshold: {
        label: "Umbral de sanguijuela",
        help: "Fallos tras los que una carta cuenta como sanguijuela: de 1 a 9999.",
        invalid: "Escribe un número entero de 1 a 9999.",
      },
      leech_action: {
        label: "Qué hacer con una sanguijuela",
        help: "Etiquetar la nota o además suspender la carta.",
        invalid: "Elige una de las opciones.",
      },
      new_review_mix: {
        label: "Orden de nuevas y repasos",
        help: "Las cartas en aprendizaje siempre van primero.",
        invalid: "Elige una de las opciones.",
      },
      enable_fuzz: {
        label: "Variar un poco los intervalos",
        help: "Evita que cartas vistas juntas vuelvan siempre juntas.",
        invalid: "Revisa esta opción.",
      },
      bury_new: {
        label: "Enterrar hermanas nuevas",
        help: "No muestra el mismo día otra carta nueva de la misma nota.",
        invalid: "Revisa esta opción.",
      },
      bury_review: {
        label: "Enterrar hermanas de repaso",
        help: "No muestra el mismo día otro repaso de la misma nota.",
        invalid: "Revisa esta opción.",
      },
      bury_interday: {
        label: "Enterrar hermanas en aprendizaje de varios días",
        help: "No muestra el mismo día otra carta en aprendizaje de la misma nota.",
        invalid: "Revisa esta opción.",
      },
      autoplay_audio: {
        label: "Reproducir el audio solo",
        help: "El anverso al mostrarlo y el reverso al revelarlo.",
        invalid: "Revisa esta opción.",
      },
      fsrs_params: {
        label: "Parámetros FSRS",
        help: "21 números separados por espacios, con punto decimal y dentro de los límites de la librería FSRS. Vacío usa los de la librería.",
        invalid:
          "Escribe 21 números dentro de los límites de la librería FSRS, o deja el campo vacío.",
      },
    },
    atPosition: (position: number) => `Revisa el valor número ${position}.`,
    checkFields: "Revisa los campos marcados.",
  },
  problems: {
    offline:
      "No se pudo conectar con el servidor. Comprueba tu conexión e inténtalo de nuevo.",
    deck_name_taken: "Ya hay un mazo con ese nombre en ese nivel.",
    preset_name_taken: "Ya hay un preajuste con ese nombre.",
    deck_not_found: "Ese mazo ya no existe.",
    preset_not_found: "Ese preajuste ya no existe.",
    deck_not_empty:
      "No se puede borrar: el mazo o alguno de sus submazos tiene cartas.",
    preset_in_use: "No se puede borrar: hay mazos que usan este preajuste.",
    default_preset: "El preajuste por defecto no se puede borrar.",
    deck_too_deep: "Los mazos admiten como máximo 10 niveles.",
    deck_cycle: "Un mazo no puede ir dentro de sí mismo ni de sus submazos.",
    deck_limit_reached: "Has llegado al máximo de 1000 mazos.",
    preset_limit_reached: "Has llegado al máximo de 100 preajustes.",
    precondition_failed:
      "Cambió en otra sesión. Revisa los datos y vuelve a intentarlo.",
    conflict:
      "Hay otro cambio en curso. Espera un momento y vuelve a intentarlo.",
    validation_error: "El servidor no aceptó los datos. Revísalos.",
    csrf_invalid: "La sesión cambió. Recarga la página e inténtalo de nuevo.",
    origin_rejected:
      "El servidor rechazó el cambio desde esta dirección. Abre myjcard en su dirección habitual.",
    content_too_large: "Los datos son demasiado grandes.",
    unauthorized:
      "No se pudo completar porque la sesión cambió. Vuelve a intentarlo.",
    server: "El servidor ha fallado. Inténtalo de nuevo en unos segundos.",
    other:
      "No se pudo completar el cambio. Recarga la página e inténtalo de nuevo.",
  },
  error: {
    heading: "Algo ha fallado",
    lead: "No se pudo mostrar la página. Inténtalo de nuevo en unos segundos.",
    retry: "Reintentar",
  },
  notFound: {
    heading: "Página no encontrada",
    lead: "La dirección no existe o ya no está disponible.",
    home: "Volver al inicio",
  },
} as const;

export type Messages = typeof messages;
