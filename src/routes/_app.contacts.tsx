import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { formatDistanceToNowStrict } from "date-fns";
import { Filter, Loader2, Plus, Search, Star, Trash2, Upload, X } from "lucide-react";
import { ImportContactsCsvDialog } from "@/components/orbit/import-contacts-csv-dialog";

import { PageShell } from "@/components/orbit/page-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  useContacts,
  useCreateContact,
  useDeleteContact,
  useUpdateContact,
} from "@/hooks/use-contacts";

export const Route = createFileRoute("/_app/contacts")({
  head: () => ({ meta: [{ title: "Contacts — Orbit Chatbot" }] }),
  component: ContactsPage,
});

type Contact = {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  notes: string | null;
  tags: string[];
  lead_score: number;
  updated_at: string;
  created_at: string;
};

function initialsOf(name: string) {
  return name
    .split(/\s+/)
    .map((w) => w[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

function ContactsPage() {
  const { data: contacts = [], isLoading } = useContacts();
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState<Contact | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

  const filtered = useMemo(
    () =>
      (contacts as Contact[]).filter(
        (c) =>
          q === "" ||
          c.full_name.toLowerCase().includes(q.toLowerCase()) ||
          (c.email ?? "").toLowerCase().includes(q.toLowerCase()),
      ),
    [contacts, q],
  );

  return (
    <PageShell
      title="Contacts"
      description={`${(contacts as Contact[]).length} contacts in your workspace.`}
      actions={
        <div className="flex gap-2">
          <Button size="sm" variant="outline" className="gap-1.5" onClick={() => setImportOpen(true)}>
            <Upload className="h-4 w-4" /> Import CSV
          </Button>
          <Button size="sm" className="gap-1.5" onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" /> New contact
          </Button>
        </div>
      }
    >
      <Card>
        <div className="flex items-center gap-2 border-b p-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search contacts…"
              className="h-9 pl-8"
            />
          </div>
          <Button size="sm" variant="outline" className="gap-1.5">
            <Filter className="h-3.5 w-3.5" /> Filter
          </Button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-secondary/40 text-xs uppercase text-muted-foreground">
              <tr>
                <th className="p-3 text-left font-medium">Contact</th>
                <th className="p-3 text-left font-medium">Phone</th>
                <th className="p-3 text-left font-medium">Tags</th>
                <th className="p-3 text-left font-medium">Score</th>
                <th className="p-3 text-left font-medium">Updated</th>
              </tr>
            </thead>
            <tbody>
              {isLoading && (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-muted-foreground">
                    <Loader2 className="mx-auto h-4 w-4 animate-spin" />
                  </td>
                </tr>
              )}
              {!isLoading && filtered.length === 0 && (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-sm text-muted-foreground">
                    No contacts yet. Click "New contact" to add one.
                  </td>
                </tr>
              )}
              {filtered.map((c) => (
                <tr
                  key={c.id}
                  className="cursor-pointer border-t transition hover:bg-secondary/30"
                  onClick={() => setSelected(c)}
                >
                  <td className="p-3">
                    <div className="flex items-center gap-2">
                      <Avatar className="h-7 w-7">
                        <AvatarFallback className="text-[10px]">
                          {initialsOf(c.full_name)}
                        </AvatarFallback>
                      </Avatar>
                      <div>
                        <div className="font-medium">{c.full_name}</div>
                        <div className="text-xs text-muted-foreground">
                          {c.email ?? "—"}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="p-3 text-muted-foreground">{c.phone ?? "—"}</td>
                  <td className="p-3">
                    <div className="flex flex-wrap gap-1">
                      {c.tags?.map((t) => (
                        <Badge key={t} variant="outline" className="text-[10px]">
                          {t}
                        </Badge>
                      ))}
                    </div>
                  </td>
                  <td className="p-3">
                    <Badge
                      variant={c.lead_score > 70 ? "default" : "secondary"}
                      className="text-[10px]"
                    >
                      {c.lead_score}
                    </Badge>
                  </td>
                  <td className="p-3 text-xs text-muted-foreground">
                    {formatDistanceToNowStrict(new Date(c.updated_at), {
                      addSuffix: true,
                    })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <ContactDetail
        contact={selected}
        onClose={() => setSelected(null)}
      />
      <CreateContactDialog open={createOpen} onOpenChange={setCreateOpen} />
      <ImportContactsCsvDialog open={importOpen} onOpenChange={setImportOpen} />
    </PageShell>
  );
}

function ContactDetail({
  contact,
  onClose,
}: {
  contact: Contact | null;
  onClose: () => void;
}) {
  const update = useUpdateContact();
  const del = useDeleteContact();
  const [notes, setNotes] = useState("");

  const current = contact;
  const currentId = current?.id ?? null;
  // sync notes when a new contact is selected
  useMemo(() => {
    setNotes(current?.notes ?? "");
  }, [currentId, current?.notes]);

  return (
    <Sheet open={!!contact} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full sm:max-w-md overflow-y-auto">
        {contact && (
          <>
            <SheetHeader>
              <div className="flex items-start gap-3">
                <Avatar className="h-14 w-14">
                  <AvatarFallback>{initialsOf(contact.full_name)}</AvatarFallback>
                </Avatar>
                <div>
                  <SheetTitle>{contact.full_name}</SheetTitle>
                  <div className="text-xs text-muted-foreground">
                    {contact.email ?? "No email"}
                  </div>
                </div>
              </div>
            </SheetHeader>
            <div className="mt-6 space-y-6 text-sm">
              <Section title="Contact info">
                <Row k="Email" v={contact.email ?? "—"} />
                <Row k="Phone" v={contact.phone ?? "—"} />
              </Section>
              <Section title="Tags">
                <div className="flex flex-wrap gap-1">
                  {contact.tags?.map((t) => (
                    <Badge key={t} variant="secondary" className="text-[11px]">
                      {t}
                      <X className="ml-1 h-3 w-3" />
                    </Badge>
                  ))}
                </div>
              </Section>
              <Section title="Lead score">
                <div className="flex items-center gap-2">
                  <Star className="h-4 w-4 text-amber-500" />
                  <span className="text-2xl font-semibold">{contact.lead_score}</span>
                  <span className="text-xs text-muted-foreground">/ 100</span>
                </div>
              </Section>
              <Section title="Notes">
                <Textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={4}
                  placeholder="Add notes about this contact…"
                />
                <Button
                  size="sm"
                  className="mt-2"
                  disabled={update.isPending || notes === (contact.notes ?? "")}
                  onClick={() =>
                    update.mutate({ id: contact.id, patch: { notes } })
                  }
                >
                  Save notes
                </Button>
              </Section>
              <div className="flex justify-end border-t pt-4">
                <Button
                  variant="destructive"
                  size="sm"
                  className="gap-1.5"
                  disabled={del.isPending}
                  onClick={() => {
                    if (confirm(`Delete ${contact.full_name}?`)) {
                      del.mutate(contact.id, { onSuccess: onClose });
                    }
                  }}
                >
                  <Trash2 className="h-4 w-4" /> Delete contact
                </Button>
              </div>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

function CreateContactDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const create = useCreateContact();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [tags, setTags] = useState("");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <span />
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New contact</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>Full name</Label>
            <Input value={fullName} onChange={(e) => setFullName(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Email</Label>
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div>
              <Label>Phone</Label>
              <Input value={phone} onChange={(e) => setPhone(e.target.value)} />
            </div>
          </div>
          <div>
            <Label>Tags (comma separated)</Label>
            <Input value={tags} onChange={(e) => setTags(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button
            disabled={!fullName.trim() || create.isPending}
            onClick={() =>
              create.mutate(
                {
                  full_name: fullName.trim(),
                  email: email.trim() || undefined,
                  phone: phone.trim() || undefined,
                  tags: tags
                    .split(",")
                    .map((t) => t.trim())
                    .filter(Boolean),
                },
                {
                  onSuccess: () => {
                    setFullName("");
                    setEmail("");
                    setPhone("");
                    setTags("");
                    onOpenChange(false);
                  },
                },
              )
            }
          >
            {create.isPending ? "Creating…" : "Create contact"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {title}
      </div>
      {children}
    </div>
  );
}
function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between border-b py-2 last:border-0">
      <span className="text-muted-foreground">{k}</span>
      <span className="font-medium">{v}</span>
    </div>
  );
}
