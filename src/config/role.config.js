export  const ROLE ={
    SUPER_ADMIN : "super_admin",
    ADMIN:"admin",
    ADMIN2: "admin2", // IT & System Control: keeps the organization's departments and posts
    USER : "user",
    GUEST : "guest",
    MASTER: "master" // Master ID: enters other users' accounts (lib/masterId.js), made only on the server
}

export const roleMap = {
  super_admin: "Super Admin",
  admin: "Admin",
  admin2: "Admin 2 (IT & System Control)",
  user: "General User",
  guest: "Guest",
  master: "Master ID",
};

// Logins that work on one area only start there; everyone else starts on their dashboard
export const ROLE_HOME = {
  super_admin: "/settings/company-details",
  admin: "/master/ledger-code",
  admin2: "/hr-management/org-structure",
  master: "/master-id",
};
