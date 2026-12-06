import { appConfig } from "../config/app.config";

const authConfig = {
  providers: [
    {
      domain: appConfig.clerk.jwtIssuerDomain,
      applicationID: appConfig.clerk.applicationID,
    },
  ],
};

export default authConfig;
