"use client";

import {
  DocumentPreviewModal,
  type DocumentPreviewModalProps
} from "../biblioteca/DocumentPreviewModal";

export type MaterialPreviewModalProps = DocumentPreviewModalProps;

export function MaterialPreviewModal(props: MaterialPreviewModalProps) {
  return <DocumentPreviewModal {...props} />;
}
