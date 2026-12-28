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
    notes: "Notas",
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
    discard: "Descartar",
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
  unsaved: {
    confirm: "Hay texto sin guardar. Si sales, se perderá. ¿Salir?",
  },
  notes: {
    title: "Notas · myjcard",
    heading: "Notas",
    create: "Nueva nota",
    pendingSearch: "Pulsa «Buscar» para ver los resultados.",
    searchLabel: "Buscar en las notas",
    search: "Buscar",
    clear: "Ver todas",
    empty: "Todavía no tienes notas. Crea la primera para empezar.",
    noResults: "Ninguna nota coincide con la búsqueda.",
    noMore: "No hay más notas.",
    noText: "(sin texto)",
    tags: "Etiquetas",
    pages: "Páginas",
    firstPage: "Primera página",
    nextPage: "Página siguiente",
    invalidSearch: (position: number | undefined) =>
      position === undefined
        ? "La búsqueda está mal escrita. Revísala con la ayuda de la búsqueda."
        : `La búsqueda está mal escrita cerca del carácter ${position}. Revísala con la ayuda de la búsqueda.`,
    longSearch:
      "La búsqueda es demasiado larga: admite 500 caracteres como mucho.",
    crowdedSearch:
      "La búsqueda tiene demasiadas condiciones: admite 20 como mucho.",
    slowSearch:
      "La búsqueda tarda demasiado. Añade condiciones que la acoten, como deck: o tag:.",
    busySearch:
      "Ya hay otras dos búsquedas en marcha. Espera un momento y vuelve a buscar.",
    staleCursor: "Esa página ya no existe. Vuelve a la primera página.",
    failed: "No se pudieron leer las notas.",
    searchHelp: {
      title: "Ayuda de la búsqueda",
      lead: "Separa las condiciones con espacios: se cumplen todas. Las comillas unen palabras y un «-» delante niega una condición.",
      rows: [
        ["perro", "El primer campo contiene ese texto."],
        ['"buenos días"', "Contiene la frase entera."],
        ["deck:Japonés::Vocabulario", "Está en ese mazo o en sus submazos."],
        ['deck:"Mi mazo"', "Un nombre con espacios va entre comillas."],
        ["tag:n5", "Tiene exactamente esa etiqueta."],
        ['note:"Básica + inversa"', "Es de ese tipo de nota."],
        [
          "is:new · is:due · is:suspended",
          "Cartas nuevas, pendientes hoy o suspendidas.",
        ],
        ["has:image · has:audio", "Con imagen o con audio."],
        ["prop:lapses>3", "Fallos: admite >, >=, <, <=, = y !=."],
        ["-tag:n5", "Sin esa etiqueta."],
      ],
      limits: "Hasta 500 caracteres y 20 condiciones.",
    },
  },
  note: {
    newTitle: "Nueva nota · myjcard",
    newHeading: "Nueva nota",
    editTitle: "Nota · myjcard",
    editHeading: "Editar nota",
    back: "Volver a las notas",
    deck: "Mazo",
    type: "Tipo de nota",
    typeOf: (name: string) => `Tipo de nota: ${name}`,
    needsDeck: "Para añadir notas, crea antes un mazo.",
    goToDecks: "Ir a los mazos",
    needsType: "No hay ningún tipo de nota.",
    tags: "Etiquetas",
    tagsHelp:
      "Separadas por espacios. Se guardan en minúsculas, hasta 50 de 1 a 100 caracteres.",
    create: "Añadir nota",
    created: "Nota añadida. Puedes escribir la siguiente.",
    seeCreated: "Ver la nota añadida",
    saved: "Cambios guardados.",
    unchanged: "No hay cambios que guardar.",
    gone: "Esta nota ya no existe. Tu texto sigue aquí para que puedas copiarlo.",
    checkFields: "Revisa los campos marcados.",
    duplicate: "Ya hay una nota de este tipo con el mismo primer campo.",
    fieldTooLong: "El campo admite como máximo 20 000 caracteres.",
    fieldInvalid: "El campo tiene caracteres que no se pueden guardar.",
    tagInvalid: (tag: string) =>
      `La etiqueta «${tag}» no vale: de 1 a 100 caracteres, sin caracteres de control.`,
    tooManyTags: "Una nota admite como máximo 50 etiquetas.",
    changedElsewhere: "La nota cambió en otra sesión.",
    changedNothingVisible: "Se guardó otro cambio sin diferencias en el texto.",
    changedValue: (label: string) => `${label} cambió. Ahora dice:`,
    keptMine: "Tú también lo cambiaste: se guardará tu texto.",
    discardOf: (label: string) => `Descartar el texto de «${label}»`,
    removedField: (label: string) =>
      `El campo «${label}» ya no existe. Este era tu texto:`,
    emptyValue: "(vacío)",
    repeat: "Revisa la nota y vuelve a guardar.",
    emptiedTitle: "Se borrarán cartas",
    emptiedLead: (count: number) =>
      count === 1
        ? "Con este cambio, esta carta se queda sin anverso y se borrará:"
        : `Con este cambio, estas ${count} cartas se quedan sin anverso y se borrarán:`,
    emptiedHistory: "Su historial de repasos se perderá. No se puede deshacer.",
    emptiedConfirm: "Borrar cartas y guardar",
    delete: "Borrar nota",
    deleteTitle: "Borrar nota",
    deleteWarning: (cards: number) =>
      cards === 1
        ? "Se borrará la nota y su carta, con su historial de repasos. No se puede deshacer."
        : `Se borrará la nota y sus ${cards} cartas, con su historial de repasos. No se puede deshacer.`,
    help: {
      title: "Ayuda del formato",
      lead: "Los campos son texto, no HTML: una etiqueta escrita se ve tal cual. Los saltos de línea se conservan.",
      write: "Se escribe",
      see: "Se ve",
      rows: [
        ["**texto**", "Negrita"],
        ["*texto*", "Cursiva"],
        ["- texto", "Lista, con el guion al inicio de la línea"],
        ["{漢字|かんじ}", "Lectura sobre el kanji"],
        ["{{c1::texto}}", "Hueco, con número del 1 al 999 (tipo Cloze)"],
        ["{{c1::texto::pista}}", "Hueco con pista"],
        ["![descripción](media:<id>)", "Imagen. La descripción siempre se ve"],
        ["[audio](media:<id>)", "Audio"],
      ],
      plainMarks:
        "Dentro de la pista de un hueco, de una lectura o de la descripción de una imagen, las marcas se ven tal como se escriben.",
      backslash:
        "Una barra invertida delante de *, {, }, [, !, -, : o de otra barra muestra ese carácter. También funciona en esos tres sitios y la barra desaparece: C:\\*.txt se ve C:*.txt.",
      clozeHint: "En un hueco, el último «::» empieza la pista.",
    },
    cards: {
      heading: "Cartas",
      clozeName: (number: number) => `Hueco ${number}`,
      unknown: "Carta",
      deck: "Mazo",
      state: "Estado",
      states: {
        new: "Nueva",
        learning: "Aprendiendo",
        review: "Repaso",
        relearning: "Reaprendiendo",
      },
      due: "Vence",
      interval: "Intervalo",
      days: (count: number) => (count === 1 ? "1 día" : `${count} días`),
      reps: "Repasos",
      lapses: "Fallos",
      suspended: "Suspendida",
      buried: "Enterrada",
      suspend: "Suspender",
      unsuspend: "Reactivar",
      bury: "Enterrar hasta mañana",
      unbury: "Desenterrar",
      move: "Mover",
      reset: "Reiniciar",
      actionOf: (action: string, card: string) => `${action}: ${card}`,
      busy: "Hay otro cambio de esta carta en marcha. Repite cuando termine.",
      moveTitle: (card: string) => `Mover ${card}`,
      destination: "Mazo de destino",
      resetTitle: (card: string) => `Reiniciar ${card}`,
      resetWarning:
        "La carta volverá a ser nueva, al final de su mazo. Perderá su intervalo, su fecha, sus repasos y sus fallos. El historial se conserva, pero no se puede deshacer.",
      changedElsewhere:
        "La carta cambió en otra sesión. Revisa cómo está ahora y repite la acción.",
      gone: "Esa carta ya no existe.",
      nowSuspended: "Ahora está suspendida.",
      nowActive: "Ahora no está suspendida.",
      nowInDeck: (deck: string) => `Ahora está en «${deck}».`,
      nowState: (state: string) => `Ahora está en estado «${state}».`,
      nowBuried: "Ahora está enterrada.",
      nowUnburied: "Ahora no está enterrada.",
    },
  },
  problems: {
    offline:
      "No se pudo conectar con el servidor. Comprueba tu conexión e inténtalo de nuevo.",
    deck_name_taken: "Ya hay un mazo con ese nombre en ese nivel.",
    preset_name_taken: "Ya hay un preajuste con ese nombre.",
    note_not_found: "Esa nota ya no existe.",
    card_not_found: "Esa carta ya no existe.",
    note_type_not_found: "Ese tipo de nota ya no existe.",
    note_fields_mismatch:
      "Los campos del tipo de nota cambiaron. Revisa la nota y vuelve a guardar.",
    note_without_cards:
      "Ninguna carta tendría anverso. Rellena los campos que usa el anverso; en Cloze, añade un hueco como {{c1::texto}}.",
    too_many_cards: "La nota daría más de 100 cartas.",
    card_too_large: "Una carta de esta nota es demasiado grande.",
    template_unclosed_tag:
      "El tipo de nota tiene un error en una plantilla y no puede generar cartas.",
    template_invalid_tag:
      "El tipo de nota tiene un error en una plantilla y no puede generar cartas.",
    template_unbalanced_section:
      "El tipo de nota tiene un error en una plantilla y no puede generar cartas.",
    template_front_side_on_front:
      "El tipo de nota tiene un error en una plantilla y no puede generar cartas.",
    template_unknown_field:
      "El tipo de nota tiene un error en una plantilla y no puede generar cartas.",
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
