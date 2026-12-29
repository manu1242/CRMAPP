import React from 'react';
import { Redirect } from 'expo-router';

/**
 * The single-page System Settings form was replaced by the sectioned screens in /admin/settings/company
 * (web parity: CRM_Mahi Views/Settings/Index.cshtml). Kept so old links and deep links still work.
 */
export default function LegacySystemSettings() {
  return <Redirect href={'/admin/settings/company' as any} />;
}
