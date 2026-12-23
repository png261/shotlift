/**
 * Pro checkout and licence configuration. Payments and licence keys are handled by Polar (polar.sh).
 * Everything here is public information: there is no access token, and there must never be one.
 */
export const PRO_CONFIG = {
  /** Where "Get Pro" sends the user: Polar's hosted checkout for the "ShotLift Pro" product. */
  checkoutUrl: 'https://buy.polar.sh/polar_cl_RKIGhBA4TylaavmnYJU3tjqJqOVynLtZ8WW0d2HpUCd',
  /** Price shown on the upgrade button. */
  priceLabel: '$9 once',
  polar: {
    organizationId: '841db1f4-7f97-4282-8a31-067c508eedc2',
    benefitId: '881c505d-4099-4d15-8749-2aeb9bb99c33',
    /** Public endpoint for client-side validation. It needs no token and allows any origin (CORS). */
    validateUrl: 'https://api.polar.sh/v1/customer-portal/license-keys/validate',
  },
};

export const isProConfigured = () => PRO_CONFIG.checkoutUrl.trim() !== '';
