export interface paths {
  "/api/v1/decks": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get: {
      parameters: {
        query?: {
          cursor?: string | null;
          limit?: number;
          state?: components["schemas"]["State"][] | null;
        };
        header?: {
          "x-trace"?: string | null;
        };
        path?: never;
        cookie?: never;
      };
      requestBody?: never;
      responses: {
        200: {
          headers: {
            [name: string]: unknown;
          };
          content: {
            "application/json": components["schemas"]["Page"];
          };
        };
        404: {
          headers: {
            [name: string]: unknown;
          };
          content: {
            "application/problem+json": components["schemas"]["Problem"];
          };
        };
      };
    };
    put?: never;
    post: {
      parameters: {
        query?: never;
        header: {
          "idempotency-key": string;
        };
        path?: never;
        cookie?: never;
      };
      requestBody: {
        content: {
          "application/json": components["schemas"]["DeckCreate"];
        };
      };
      responses: {
        201: {
          headers: {
            ETag: string;
            Location?: string;
            [name: string]: unknown;
          };
          content: {
            "application/json": components["schemas"]["DeckRead"];
          };
        };
      };
    };
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/api/v1/decks/{deck_id}": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    post?: never;
    delete: {
      parameters: {
        query?: never;
        header?: never;
        path: {
          deck_id: string;
        };
        cookie?: never;
      };
      requestBody?: never;
      responses: {
        204: {
          headers: {
            [name: string]: unknown;
          };
          content?: never;
        };
      };
    };
    options?: never;
    head?: never;
    patch: {
      parameters: {
        query?: never;
        header?: {
          "if-match"?: string | null;
        };
        path: {
          deck_id: string;
        };
        cookie?: never;
      };
      requestBody?: {
        content: {
          "application/json": components["schemas"]["DeckCreate"] | null;
        };
      };
      responses: {
        200: {
          headers: {
            [name: string]: unknown;
          };
          content: {
            "application/json": components["schemas"]["DeckRead"];
          };
        };
      };
    };
    trace?: never;
  };
  "/api/v1/login": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    post: {
      parameters: {
        query?: never;
        header?: never;
        path?: never;
        cookie?: never;
      };
      requestBody: {
        content: {
          "application/json": components["schemas"]["Login"];
        };
      };
      responses: {
        204: {
          headers: {
            [name: string]: unknown;
          };
          content?: never;
        };
      };
    };
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/api/v1/login-form": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    post: {
      parameters: {
        query?: never;
        header?: never;
        path?: never;
        cookie?: never;
      };
      requestBody: {
        content: {
          "application/x-www-form-urlencoded": components["schemas"]["Body_lf_api_v1_login_form_post"];
        };
      };
      responses: {
        204: {
          headers: {
            [name: string]: unknown;
          };
          content?: never;
        };
      };
    };
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/api/v1/media": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    post: {
      parameters: {
        query?: never;
        header?: never;
        path?: never;
        cookie?: never;
      };
      requestBody: {
        content: {
          "multipart/form-data": components["schemas"]["Body_up_api_v1_media_post"];
        };
      };
      responses: {
        200: {
          headers: {
            [name: string]: unknown;
          };
          content: {
            "application/json": components["schemas"]["Open"];
          };
        };
      };
    };
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/api/v1/medias": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    post: {
      parameters: {
        query?: never;
        header?: never;
        path?: never;
        cookie?: never;
      };
      requestBody: {
        content: {
          "multipart/form-data": components["schemas"]["Body_ups_api_v1_medias_post"];
        };
      };
      responses: {
        200: {
          headers: {
            [name: string]: unknown;
          };
          content: {
            "application/json": components["schemas"]["Empty"];
          };
        };
      };
    };
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/api/v1/notes": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    post: {
      parameters: {
        query?: never;
        header?: never;
        path?: never;
        cookie?: never;
      };
      requestBody: {
        content: {
          "application/json": components["schemas"]["Note-Input"];
        };
      };
      responses: {
        200: {
          headers: {
            [name: string]: unknown;
          };
          content: {
            "application/json": components["schemas"]["Note-Output"];
          };
        };
      };
    };
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/api/v1/search": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get: {
      parameters: {
        query: {
          q: string;
          direction?: "asc" | "desc";
        };
        header?: never;
        path?: never;
        cookie?: {
          seen?: boolean;
        };
      };
      requestBody?: never;
      responses: {
        200: {
          headers: {
            [name: string]: unknown;
          };
          content: {
            "application/json": components["schemas"]["Note-Output"][];
          };
        };
      };
    };
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
}

export interface components {
  schemas: {
    Body_lf_api_v1_login_form_post: {
      username: string;
    };
    Body_up_api_v1_media_post: {
      file: string;
      note?: string | null;
    };
    Body_ups_api_v1_medias_post: {
      files: string[];
    };
    Cloze: {
      blanks: number[];
      kind: "cloze" | "cloze_v2";
    };
    DeckCreate: {
      name: string;
      parent_id?: string | null;
      tags: string[];
    };
    DeckRead: {
      children: components["schemas"]["DeckRead"][];
      counts: {
        [key: string]: number;
      };
      created_at: string;
      id: string;
      name: string;
      readonly path: string;
      rating: components["schemas"]["Rating"];
      state: components["schemas"]["State"];
    };
    Empty: Record<string, never>;
    FieldError: {
      loc: (string | number)[];
      msg: string;
    };
    Login: {
      password: string;
      username: string;
    };
    "Note-Input": {
      content: components["schemas"]["Text"] | components["schemas"]["Cloze"];
      either?:
        components["schemas"]["Text"] | components["schemas"]["Cloze"] | null;
      extra: {
        [key: string]: unknown;
      };
      fields: {
        [key: string]: string;
      };
      flag: true | 1 | "x" | null;
      matrix: (number | null)[][];
      price: number | string;
    };
    "Note-Output": {
      content: components["schemas"]["Text"] | components["schemas"]["Cloze"];
      either?:
        components["schemas"]["Text"] | components["schemas"]["Cloze"] | null;
      extra: {
        [key: string]: unknown;
      };
      fields: {
        [key: string]: string;
      };
      flag: true | 1 | "x" | null;
      matrix: (number | null)[][];
      price: string;
    };
    Open: {
      a: number;
    } & {
      [key: string]: unknown;
    };
    Page: {
      items: components["schemas"]["DeckRead"][];
      next_cursor: string | null;
    };
    Problem: {
      code: string;
      errors: components["schemas"]["FieldError"][] | null;
      status: number;
      title: string;
      type: string;
    };
    Rating: 1 | 3;
    Special: components["schemas"]["DeckCreate"] & {
      kind: "special";
    };
    State: "new" | "review";
    Text: {
      kind: "text";
      text: string;
    };
  };
}
