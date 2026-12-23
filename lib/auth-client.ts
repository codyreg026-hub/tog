"use client";

import type { BetterAuthClientPlugin } from "better-auth/client";
import { createAuthClient } from "better-auth/react";

const userFields = {
  id: "infer-user-fields",
  $InferServerPlugin: {
    schema: {
      user: {
        fields: {
          role: {
            type: "string",
            required: false,
            defaultValue: "CUSTOMER",
            input: false,
          },
          isActive: {
            type: "boolean",
            required: false,
            defaultValue: true,
            input: false,
          },
          phone: {
            type: "string",
            required: true,
            input: true,
          },
        },
      },
    },
  },
} as const satisfies BetterAuthClientPlugin;

export const authClient = createAuthClient({
  plugins: [userFields],
});
