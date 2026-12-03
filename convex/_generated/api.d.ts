/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as accounts from "../accounts.js";
import type * as friends from "../friends.js";
import type * as interactions from "../interactions.js";
import type * as lib_lockVerification from "../lib/lockVerification.js";
import type * as lib_storageQuota from "../lib/storageQuota.js";
import type * as mediaAccess from "../mediaAccess.js";
import type * as memories from "../memories.js";
import type * as moderation from "../moderation.js";
import type * as profiles from "../profiles.js";
import type * as r2 from "../r2.js";
import type * as security from "../security.js";
import type * as spaces from "../spaces.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  accounts: typeof accounts;
  friends: typeof friends;
  interactions: typeof interactions;
  "lib/lockVerification": typeof lib_lockVerification;
  "lib/storageQuota": typeof lib_storageQuota;
  mediaAccess: typeof mediaAccess;
  memories: typeof memories;
  moderation: typeof moderation;
  profiles: typeof profiles;
  r2: typeof r2;
  security: typeof security;
  spaces: typeof spaces;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
