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
    description: "Repaso espaciado personal con tarjetas, imágenes y audio.",
  },
  home: {
    heading: "myjcard",
    lead: "Repasa tus tarjetas en el momento justo para no olvidarlas.",
    signedInAs: (username: string) => `Has entrado como ${username}.`,
    signOut: "Salir",
    signingOut: "Saliendo…",
    signOutRefused:
      "El servidor no aceptó cerrar la sesión. Recarga la página e inténtalo de nuevo.",
    signOutFailed:
      "No se pudo cerrar la sesión. Comprueba tu conexión e inténtalo de nuevo.",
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
