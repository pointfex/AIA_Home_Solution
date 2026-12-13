import {
  permissionActions,
  permissionResources,
  type DemoRole,
  type MatrixScope,
} from "../../lib/business/role-matrix.ts";

const scopes = (resources: readonly string[], actions: readonly string[]) =>
  resources.flatMap((r) => actions.map((a) => `${r}.${a}` as MatrixScope));
export function initialDemoRoles(): DemoRole[] {
  return [
    {
      id: "DEMO-ROOT",
      name: "Root Admin",
      kind: "SUPER_ADMIN",
      scopes: scopes(permissionResources, permissionActions),
    },
    {
      id: "DEMO-CONTENT",
      name: "Content Admin",
      kind: "ADMIN",
      scopes: scopes(
        ["products", "services", "content"],
        ["view", "create", "edit", "publish", "export"],
      ),
    },
    {
      id: "DEMO-PRODUCT",
      name: "Product Staff",
      kind: "STAFF",
      scopes: scopes(["products", "inventory"], ["view", "create", "edit"]),
    },
    {
      id: "DEMO-OPERATIONS",
      name: "Operations Staff",
      kind: "STAFF",
      scopes: scopes(["requests", "services"], ["view", "create", "edit"]),
    },
    {
      id: "DEMO-ACCOUNTS",
      name: "Accounts Staff",
      kind: "STAFF",
      scopes: scopes(
        ["quotations", "sales", "payments", "documents"],
        ["view", "create", "edit", "export"],
      ),
    },
  ];
}
