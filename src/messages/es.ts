export const messages = {
  app: {
    title: "myjcard",
    description: "Repaso espaciado personal con tarjetas, imágenes y audio.",
  },
  home: {
    heading: "myjcard",
    lead: "Repasa tus tarjetas en el momento justo para no olvidarlas.",
    signIn: "Entrar",
  },
  notFound: {
    heading: "Página no encontrada",
    lead: "La dirección no existe o ya no está disponible.",
    home: "Volver al inicio",
  },
} as const;

export type Messages = typeof messages;
