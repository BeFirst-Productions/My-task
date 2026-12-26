"use client";

import { useState, useEffect, useCallback } from "react";
import { getStoredUser, type AuthUser } from "@/services/auth.service";
import { resolveUserPermissions, type ModuleAction } from "@/services/user.service";

/**
 * Resolves the active user's effective granular permission map:
 * Record<moduleId, ModuleAction[]>.
 *
 * Uses backend-resolved `user.permissions` when available, falling back to
 * `resolveUserPermissions(role, customPermissions)` for backwards compatibility
 * with any older session payloads.
 */
export function getEffectivePermissions(
  user?: Pick<AuthUser, "role" | "customPermissions" | "permissions"> | null
): Record<string, ModuleAction[]> {
  if (!user) return {};
  if (user.permissions && typeof user.permissions === "object") {
    return user.permissions;
  }
  return resolveUserPermissions(user.role, user.customPermissions);
}

/**
 * Checks whether the user has access to at least one action in `moduleId`.
 */
export function hasModuleAccess(
  user: Pick<AuthUser, "role" | "customPermissions" | "permissions" | "permittedModules"> | null | undefined,
  moduleId: string
): boolean {
  if (!user) return false;
  if (user.role === "SUPER_ADMIN") return true;

  const perms = getEffectivePermissions(user);
  const actions = perms[moduleId];
  if (Array.isArray(actions)) {
    return actions.length > 0;
  }
  return Array.isArray(user.permittedModules) && user.permittedModules.includes(moduleId);
}

/**
 * Checks whether the user is permitted to perform a specific `action`
 * (e.g. "list", "create", "edit", "delete", "view", "export", "dismiss")
 * within `moduleId`.
 */
export function hasModuleAction(
  user: Pick<AuthUser, "role" | "customPermissions" | "permissions"> | null | undefined,
  moduleId: string,
  action: ModuleAction
): boolean {
  if (!user) return false;
  if (user.role === "SUPER_ADMIN") return true;

  const perms = getEffectivePermissions(user);
  const actions = perms[moduleId];
  return Array.isArray(actions) && actions.includes(action);
}

/**
 * Reactive React hook subscribing to stored user session & live permission refreshes.
 */
export function usePermissions(overrideUser?: AuthUser | null) {
  const [storedUser, setStoredUser] = useState<AuthUser | null>(() => overrideUser ?? getStoredUser());

  useEffect(() => {
    if (overrideUser) {
      setStoredUser(overrideUser);
      return;
    }
    setStoredUser(getStoredUser());

    const syncUser = () => {
      setStoredUser(getStoredUser());
    };

    window.addEventListener("storage", syncUser);
    window.addEventListener("userUpdated", syncUser);
    return () => {
      window.removeEventListener("storage", syncUser);
      window.removeEventListener("userUpdated", syncUser);
    };
  }, [overrideUser]);

  const user = overrideUser ?? storedUser;
  const permissions = getEffectivePermissions(user);

  const hasModule = useCallback(
    (moduleId: string) => hasModuleAccess(user, moduleId),
    [user]
  );

  const canDo = useCallback(
    (moduleId: string, action: ModuleAction) => hasModuleAction(user, moduleId, action),
    [user]
  );

  return {
    user,
    permissions,
    isSuperAdmin: user?.role === "SUPER_ADMIN",
    hasModule,
    canDo,
  };
}
