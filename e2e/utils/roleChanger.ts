import { APIRequestContext } from "@playwright/test";

const BASE_URL = process.env.BASE_URL || "https://t-blazemeter.g-quickbid.gpa.gov.il";
const ADMIN_IDNUM = process.env.ADMIN_IDNUM || "999801202";
const TEST_USER_TZ = process.env.TEST_USER_IDNUM || "900804980";

interface RoleChangeConfig {
    roleId: number;
    adminToken: string;
}

/**
 * Gets the current permissionId for the test user (goldi).
 */
async function getUserPermissionId(
    request: APIRequestContext,
    adminToken: string
): Promise<number> {
    const response = await request.get(
        `${BASE_URL}/api/Permissions/gpa/Users/GetUserAndUnit`,
        {
            headers: {
                Authorization: adminToken,
                Idnum: TEST_USER_TZ,
            },
        }
    );

    const body = await response.json();
    return body.permissions[0].permissionId;
}

/**
 * Changes the role of the test user (goldi) to the specified roleId.
 * Uses the admin user's token who has permanent permissions to manage roles.
 */
export async function changeUserRole(
    request: APIRequestContext,
    config: RoleChangeConfig
): Promise<void> {
    const permissionId = await getUserPermissionId(request, config.adminToken);

    const payload = {
        PermissionRoles: [
            {
                rolesId: [config.roleId],
                officeId: 73,
                unitId: 74,
                userTZ: TEST_USER_TZ,
                status: "existing",
            },
        ],
        userPermissionIds: [permissionId],
        lastName: "הון",
        firstName: "גולדי",
        mobileAreaCodeId: 1,
        mobileNumber: "0000000",
        phoneAreaCodeId: 1,
        phoneNumber: "0000000",
        tz: TEST_USER_TZ,
        eMail: "goldieHawn@puibzg3f.mailosaur.net",
        isUnitManager: false,
        job: "dynamic",
        status: true,
    };

    await request.post(
        `${BASE_URL}/api/Permissions/gpa/Users/AddOrUpdateUser`,
        {
            headers: {
                Authorization: config.adminToken,
                Idnum: ADMIN_IDNUM,
            },
            data: payload,
        }
    );
}
