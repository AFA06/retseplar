import type { Metadata } from "next";
import { CreatorFields } from "@/components/admin/CreatorFields";
import { NewBloggerForm } from "@/components/admin/NewBloggerForm";
import { Field, PageHeader, Panel, TextInput } from "@/components/admin/ui";
import { getT } from "@/i18n/server";
import { requireAdminPage } from "@/server/admin";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("adm.newCreator") };
}

export default async function NewCreatorPage() {
  const [, t] = await Promise.all([requireAdminPage(), getT()]);
  return (
    <>
      <PageHeader back={{ href: "/admin/creators", label: t("adm.nav.creators") }} title={t("adm.newCreator")} description={t("adm.blogger.desc")} />
      <Panel className="max-w-3xl">
        <NewBloggerForm>
          <Field label={t("adm.blogger.email")} htmlFor="email" hint={t("adm.login.emailHint")}>
            <TextInput id="email" name="email" type="email" inputMode="email" required placeholder="name@mail.com" />
          </Field>
          <CreatorFields slugOptional />
        </NewBloggerForm>
      </Panel>
    </>
  );
}
