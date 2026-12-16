"use client";

import dynamic from "next/dynamic";
import "swagger-ui-react/swagger-ui.css";

const SwaggerUI = dynamic(() => import("swagger-ui-react"), { ssr: false });

/** Why: client-only Swagger UI avoids SSR issues with swagger-ui-react. */
export function SwaggerClient() {
  return (
    <SwaggerUI
      url="/api/openapi"
      docExpansion="list"
      defaultModelsExpandDepth={1}
      filter
      persistAuthorization
      withCredentials
    />
  );
}
