SELECT
    (SELECT count(*)
     FROM auth.users) AS auth_user_count,

    (SELECT count(*)
     FROM auth.users
     WHERE lower(email) = lower('pduy14102004@gmail.com')
    ) AS matching_auth_users,

    (SELECT count(*)
     FROM public.profiles p
     JOIN auth.users u ON u.id = p.id
     WHERE lower(u.email) = lower('pduy14102004@gmail.com')
    ) AS matching_profiles,

    (SELECT count(*)
     FROM public.account_deletion_requests r
     JOIN auth.users u ON u.id = r.user_id
     WHERE lower(u.email) = lower('pduy14102004@gmail.com')
    ) AS matching_deletion_requests;