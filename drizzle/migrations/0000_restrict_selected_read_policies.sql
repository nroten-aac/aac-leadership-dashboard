DROP POLICY IF EXISTS "Authenticated can view payouts" ON public.building_campaign_payouts;
CREATE POLICY "Approved users can view payouts"
ON public.building_campaign_payouts FOR SELECT TO authenticated
USING (
  private.has_role(auth.uid(), 'admin'::public.app_role)
  OR private.has_role(auth.uid(), 'viewer'::public.app_role)
);

DROP POLICY IF EXISTS "Authenticated users can view attendance" ON public.attendance;
CREATE POLICY "Approved users can view attendance"
ON public.attendance FOR SELECT TO authenticated
USING (
  private.has_role(auth.uid(), 'admin'::public.app_role)
  OR private.has_role(auth.uid(), 'viewer'::public.app_role)
);

DROP POLICY IF EXISTS "Authenticated can view monthly_giving" ON public.monthly_giving;
CREATE POLICY "Approved users can view monthly giving"
ON public.monthly_giving FOR SELECT TO authenticated
USING (
  private.has_role(auth.uid(), 'admin'::public.app_role)
  OR private.has_role(auth.uid(), 'viewer'::public.app_role)
);

DROP POLICY IF EXISTS "Authenticated users can view member_groups" ON public.member_groups;
CREATE POLICY "Approved users can view member groups"
ON public.member_groups FOR SELECT TO authenticated
USING (
  private.has_role(auth.uid(), 'admin'::public.app_role)
  OR private.has_role(auth.uid(), 'viewer'::public.app_role)
);

DROP POLICY IF EXISTS "Authenticated can view action steps" ON public.member_action_steps;
CREATE POLICY "Approved users can view action steps"
ON public.member_action_steps FOR SELECT TO authenticated
USING (
  private.has_role(auth.uid(), 'admin'::public.app_role)
  OR private.has_role(auth.uid(), 'viewer'::public.app_role)
);

DROP POLICY IF EXISTS "Authenticated users can view enrollments" ON public.program_enrollments;
CREATE POLICY "Approved users can view enrollments"
ON public.program_enrollments FOR SELECT TO authenticated
USING (
  private.has_role(auth.uid(), 'admin'::public.app_role)
  OR private.has_role(auth.uid(), 'viewer'::public.app_role)
);

DROP POLICY IF EXISTS "Authenticated can view building_fund_accounts" ON public.building_fund_accounts;
CREATE POLICY "Approved users can view building fund accounts"
ON public.building_fund_accounts FOR SELECT TO authenticated
USING (
  private.has_role(auth.uid(), 'admin'::public.app_role)
  OR private.has_role(auth.uid(), 'viewer'::public.app_role)
);

DROP POLICY IF EXISTS "Users can view all profiles" ON public.profiles;
CREATE POLICY "Users can view own profile and admins can view all"
ON public.profiles FOR SELECT TO authenticated
USING (
  user_id = auth.uid()
  OR private.has_role(auth.uid(), 'admin'::public.app_role)
);

DROP POLICY IF EXISTS "Authenticated can view action_completions" ON public.action_completions;
DROP POLICY IF EXISTS "auth read action_completions" ON public.action_completions;
CREATE POLICY "Approved users can view action completions"
ON public.action_completions FOR SELECT TO authenticated
USING (
  private.has_role(auth.uid(), 'admin'::public.app_role)
  OR private.has_role(auth.uid(), 'viewer'::public.app_role)
);

DROP POLICY IF EXISTS "auth read activity_events" ON public.activity_events;
CREATE POLICY "Approved users can view activity events"
ON public.activity_events FOR SELECT TO authenticated
USING (
  private.has_role(auth.uid(), 'admin'::public.app_role)
  OR private.has_role(auth.uid(), 'viewer'::public.app_role)
);

DROP POLICY IF EXISTS "Authenticated can view members" ON public.members;
CREATE POLICY "Approved users can view members"
ON public.members FOR SELECT TO authenticated
USING (
  private.has_role(auth.uid(), 'admin'::public.app_role)
  OR private.has_role(auth.uid(), 'viewer'::public.app_role)
);

DROP POLICY IF EXISTS "Authenticated can view stage history" ON public.discipleship_stage_history;
CREATE POLICY "Approved users can view stage history"
ON public.discipleship_stage_history FOR SELECT TO authenticated
USING (
  private.has_role(auth.uid(), 'admin'::public.app_role)
  OR private.has_role(auth.uid(), 'viewer'::public.app_role)
);

DROP POLICY IF EXISTS "Authenticated can view donations" ON public.donations;
CREATE POLICY "Approved users can view donations"
ON public.donations FOR SELECT TO authenticated
USING (
  private.has_role(auth.uid(), 'admin'::public.app_role)
  OR private.has_role(auth.uid(), 'viewer'::public.app_role)
);

DROP POLICY IF EXISTS "Authenticated can view pastoral note entries" ON public.pastoral_note_entries;
CREATE POLICY "Approved users can view pastoral note entries"
ON public.pastoral_note_entries FOR SELECT TO authenticated
USING (
  private.has_role(auth.uid(), 'admin'::public.app_role)
  OR private.has_role(auth.uid(), 'viewer'::public.app_role)
);