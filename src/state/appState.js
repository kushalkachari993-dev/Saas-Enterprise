export const initialAppState = {
  sessionUserId: "owner-kerala",
  activeTenantId: "kerala-rubber-mart",
  users: [],
  tenants: [],
  auditLogs: []
};

export function appReducer(state, action) {
  if (action.type === "hydrate") {
    return {
      ...state,
      ...action.payload,
      users: action.payload.users || [],
      tenants: action.payload.tenants || [],
      auditLogs: action.payload.auditLogs || []
    };
  }
  return state;
}

export function selectSessionUser(state) {
  return state.users.find((user) => user.id === state.sessionUserId) || state.users[0];
}

export function selectTenant(state) {
  const user = selectSessionUser(state);
  const tenantId = user?.isSuperAdmin ? state.activeTenantId : user?.tenantId || state.activeTenantId;
  return state.tenants.find((tenant) => tenant.id === tenantId) || state.tenants[0];
}
