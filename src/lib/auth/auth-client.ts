"use client";

import { createAuthClient } from "better-auth/react";
import { inferAdditionalFields } from "better-auth/client/plugins";
import type { auth } from "./auth";

/** Browser auth client. `inferAdditionalFields` types the user-settable fields (phone, marketingOptIn). */
export const authClient = createAuthClient({ plugins: [inferAdditionalFields<typeof auth>()] });

export const { signIn, signUp, signOut, useSession } = authClient;
