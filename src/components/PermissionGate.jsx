import React from 'react';
import { usePermissions } from '../permissions/usePermissions';
export default function PermissionGate({ permission, children }) {
  return usePermissions().can(permission) ? children : null;
}
