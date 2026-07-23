import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";

import {
  createContact,
  deleteContact,
  listContacts,
  updateContact,
} from "@/lib/contacts.functions";
import { useWorkspaceId } from "@/lib/orbit-context";

export function useContacts() {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(listContacts);
  return useQuery({
    queryKey: ["contacts", workspaceId],
    enabled: !!workspaceId,
    queryFn: () => fn({ data: { workspaceId: workspaceId! } }),
  });
}

export function useCreateContact() {
  const qc = useQueryClient();
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(createContact);
  return useMutation({
    mutationFn: (input: {
      full_name: string;
      email?: string;
      phone?: string;
      notes?: string;
      tags?: string[];
    }) => fn({ data: { workspaceId: workspaceId!, ...input } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["contacts", workspaceId] });
      toast.success("Contact added");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useUpdateContact() {
  const qc = useQueryClient();
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(updateContact);
  return useMutation({
    mutationFn: (input: { id: string; patch: Record<string, unknown> }) =>
      fn({ data: { id: input.id, workspaceId: workspaceId!, patch: input.patch as never } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["contacts", workspaceId] });
      toast.success("Contact updated");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useDeleteContact() {
  const qc = useQueryClient();
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(deleteContact);
  return useMutation({
    mutationFn: (id: string) => fn({ data: { id, workspaceId: workspaceId! } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["contacts", workspaceId] });
      toast.success("Contact deleted");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}
