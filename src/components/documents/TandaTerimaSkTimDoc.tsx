"use client";

import React from "react";
import { HeaderData } from "@/lib/types";
import { SkTimDocumentSheet } from "./SkTimDocumentSheet";

interface TandaTerimaSkTimDocProps {
  header: HeaderData;
  isBundleMode?: boolean;
}

export const TandaTerimaSkTimDoc: React.FC<TandaTerimaSkTimDocProps> = ({
  header,
  isBundleMode = false,
}) => {
  return (
    <SkTimDocumentSheet
      header={header}
      variant="tanda-terima"
      isBundleMode={isBundleMode}
    />
  );
};
