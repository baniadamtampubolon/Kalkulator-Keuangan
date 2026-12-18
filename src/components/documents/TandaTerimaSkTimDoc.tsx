"use client";

import React from "react";
import { HeaderData } from "@/lib/types";
import { SkTimDocumentSheet } from "./SkTimDocumentSheet";

interface TandaTerimaSkTimDocProps {
  header: HeaderData;
  setHeader?: React.Dispatch<React.SetStateAction<HeaderData>>;
  isBundleMode?: boolean;
}

export const TandaTerimaSkTimDoc: React.FC<TandaTerimaSkTimDocProps> = ({
  header,
  setHeader,
  isBundleMode = false,
}) => {
  return (
    <SkTimDocumentSheet
      header={header}
      setHeader={setHeader}
      variant="tanda-terima"
      isBundleMode={isBundleMode}
    />
  );
};
