import {
  AdminPermissionGrant,
  ClassGroup,
  DelegablePermissionKey,
  StageConfig,
} from '../types/platform';
import type { AdminAccount, AdminPermission } from '../services/db';

export const DELEGABLE_SECTIONS_META: {
  id: DelegablePermissionKey;
  label: string;
  hint?: string;
}[] = [
  { id: 'sessions', label: 'الحصص' },
  { id: 'assignments', label: 'الواجبات' },
  { id: 'trainings', label: 'التدريبات' },
  { id: 'exams', label: 'الاختبارات' },
  { id: 'attendance', label: 'الحضور والغياب' },
  {
    id: 'access_and_payments',
    label: 'طلبات الدخول وطلبات الدفع',
    hint: 'صلاحية واحدة مرتبطة',
  },
];

export interface ResolvedSectionScope {
  hasAccess: boolean;
  unrestricted: boolean;
  allowedStageIds: Set<string>;
  allowedGradeIds: Set<string>;
  allowedGroupIds: Set<string>;
}

export function grantsToLegacyPermissions(
  grants: AdminPermissionGrant[]
): AdminPermission[] {
  const perms = new Set<AdminPermission>();
  for (const g of grants) {
    if (g.section === 'access_and_payments') {
      perms.add('access_requests');
      perms.add('payment_requests');
    } else {
      perms.add(g.section);
    }
  }
  return Array.from(perms);
}

export function resolveAdminSectionScope(
  admin: AdminAccount | null,
  section: DelegablePermissionKey,
  stages: StageConfig[],
  groups: ClassGroup[]
): ResolvedSectionScope {
  const empty: ResolvedSectionScope = {
    hasAccess: false,
    unrestricted: false,
    allowedStageIds: new Set(),
    allowedGradeIds: new Set(),
    allowedGroupIds: new Set(),
  };

  if (!admin) return empty;

  const allStageIds = new Set(stages.map((s) => s.id));
  const allGradeIds = new Set(stages.flatMap((s) => s.grades.map((g) => g.id)));
  const allGroupIds = new Set(groups.map((gr) => gr.id));

  if (admin.isSuperAdmin) {
    return {
      hasAccess: true,
      unrestricted: true,
      allowedStageIds: allStageIds,
      allowedGradeIds: allGradeIds,
      allowedGroupIds: allGroupIds,
    };
  }

  const allGrants = admin.permissionGrants || [];
  const matchingGrants = allGrants.filter((g) => g.section === section);

  // Backward compatibility if an existing custom admin has legacy permissions without permissionGrants
  if (allGrants.length === 0) {
    const legacyMatch =
      section === 'access_and_payments'
        ? admin.permissions.includes('access_requests') ||
          admin.permissions.includes('payment_requests')
        : admin.permissions.includes(section);

    if (legacyMatch) {
      return {
        hasAccess: true,
        unrestricted: true,
        allowedStageIds: allStageIds,
        allowedGradeIds: allGradeIds,
        allowedGroupIds: allGroupIds,
      };
    }
    return empty;
  }

  if (matchingGrants.length === 0) {
    return empty;
  }

  const allowedStageIds = new Set<string>();
  const allowedGradeIds = new Set<string>();
  const allowedGroupIds = new Set<string>();

  const gradeToStage = new Map<string, string>();
  stages.forEach((st) => {
    st.grades.forEach((gr) => {
      gradeToStage.set(gr.id, st.id);
    });
  });

  for (const grant of matchingGrants) {
    // 1. Whole stages granted
    for (const stId of grant.stageIds || []) {
      allowedStageIds.add(stId);
      const stObj = stages.find((s) => s.id === stId);
      const stGradeIds = new Set((stObj?.grades || []).map((g) => g.id));
      stGradeIds.forEach((gid) => allowedGradeIds.add(gid));
      groups.forEach((grp) => {
        if (grp.stageId === stId || stGradeIds.has(grp.gradeId)) {
          allowedGroupIds.add(grp.id);
        }
      });
    }

    // 2. Whole grades granted
    for (const grId of grant.gradeIds || []) {
      allowedGradeIds.add(grId);
      const ownerStage = gradeToStage.get(grId);
      if (ownerStage) allowedStageIds.add(ownerStage);
      groups.forEach((grp) => {
        if (grp.gradeId === grId) {
          allowedGroupIds.add(grp.id);
        }
      });
    }

    // 3. Specific groups granted
    for (const grpId of grant.groupIds || []) {
      allowedGroupIds.add(grpId);
      const grp = groups.find((g) => g.id === grpId);
      if (grp) {
        allowedGradeIds.add(grp.gradeId);
        const stId = grp.stageId || gradeToStage.get(grp.gradeId);
        if (stId) allowedStageIds.add(stId);
      }
    }
  }

  return {
    hasAccess:
      allowedStageIds.size > 0 ||
      allowedGradeIds.size > 0 ||
      allowedGroupIds.size > 0,
    unrestricted: false,
    allowedStageIds,
    allowedGradeIds,
    allowedGroupIds,
  };
}

export function isItemAllowedInScope(
  scope: ResolvedSectionScope | undefined,
  gradeId?: string,
  groupId?: string
): boolean {
  if (!scope || scope.unrestricted) return true;
  if (!scope.hasAccess) return false;
  if (groupId) {
    return scope.allowedGroupIds.has(groupId);
  }
  if (gradeId) {
    return scope.allowedGradeIds.has(gradeId);
  }
  return false;
}

export function checkDuplicateGrant(
  existingGrants: AdminPermissionGrant[],
  section: DelegablePermissionKey,
  target: { stageIds: string[]; gradeIds: string[]; groupIds: string[] },
  stages: StageConfig[],
  groups: ClassGroup[]
): string | null {
  const sectionGrants = existingGrants.filter((g) => g.section === section);
  if (sectionGrants.length === 0) return null;

  const grantedStages = new Set<string>();
  const grantedGrades = new Set<string>();
  const grantedGroups = new Set<string>();

  for (const g of sectionGrants) {
    g.stageIds.forEach((id) => grantedStages.add(id));
    g.gradeIds.forEach((id) => grantedGrades.add(id));
    g.groupIds.forEach((id) => grantedGroups.add(id));
  }

  const gradeToStage = new Map<string, string>();
  stages.forEach((st) => {
    st.grades.forEach((gr) => gradeToStage.set(gr.id, st.id));
  });

  // Check groups
  for (const grpId of target.groupIds) {
    if (grantedGroups.has(grpId)) {
      return 'تم إضافة هذه المجموعة إلى هذا القسم';
    }
    const grp = groups.find((g) => g.id === grpId);
    if (grp) {
      if (
        grantedGrades.has(grp.gradeId) ||
        grantedStages.has(grp.stageId || gradeToStage.get(grp.gradeId) || '')
      ) {
        return 'تم إضافة هذه المجموعة إلى هذا القسم';
      }
    }
  }

  // Check grades
  for (const grId of target.gradeIds) {
    if (grantedGrades.has(grId)) {
      return 'تم إضافة هذه السنة الدراسية إلى هذا القسم';
    }
    const stId = gradeToStage.get(grId);
    if (stId && grantedStages.has(stId)) {
      return 'تم إضافة هذه السنة الدراسية إلى هذا القسم';
    }
  }

  // Check stages
  for (const stId of target.stageIds) {
    if (grantedStages.has(stId)) {
      return 'تم إضافة هذه المرحلة إلى هذا القسم';
    }
  }

  return null;
}

export function getSectionLabelArabic(section: DelegablePermissionKey): string {
  return (
    DELEGABLE_SECTIONS_META.find((s) => s.id === section)?.label || section
  );
}

export function formatGrantScopeText(
  grant: AdminPermissionGrant,
  stages: StageConfig[],
  groups: ClassGroup[]
): string {
  const allGrades = stages.flatMap((s) => s.grades);
  const parts: string[] = [];

  for (const stId of grant.stageIds || []) {
    const title = stages.find((s) => s.id === stId)?.title || stId;
    parts.push(`${title} (كاملة)`);
  }
  for (const grId of grant.gradeIds || []) {
    const title = allGrades.find((g) => g.id === grId)?.title || grId;
    parts.push(title);
  }
  for (const grpId of grant.groupIds || []) {
    const grp = groups.find((g) => g.id === grpId);
    if (grp) {
      const gradeShort =
        allGrades.find((g) => g.id === grp.gradeId)?.shortTitle || '';
      parts.push(gradeShort ? `${grp.name} (${gradeShort})` : grp.name);
    } else {
      parts.push(grpId);
    }
  }

  return parts.length > 0 ? parts.join('، ') : 'نطاق غير محدد';
}
