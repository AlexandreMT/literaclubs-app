/** The book an import answers with; `created` is false when the catalog already held the edition. */
export type ImportedBookDTO = {
  workId: string;
  editionId: string;
  created: boolean;
};
