-- Copy Desk: a journalist-trained copy chief that rewrites every piece of customer-facing brief copy after the Brief Editor.
insert into public.desks (id, name, department, owner_role, phase, build_order, enabled, description) values
 ('copy_desk','Copy Desk','editorial','copy_chief','free_scan',35,true,'Rewrites customer-facing brief copy into plain, newsroom-quality copy; facts unchanged, checked by readability and plain-language linters')
on conflict (id) do nothing;
