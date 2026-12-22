//! Which addresses the server may call when somebody else chose the name: a link in a post, a page to read, an outside
//! server the assistant uses, the owner's own model endpoint. One rule for all of them, applied to the *resolved*
//! address, because a public name can point at a private one.

use std::net::{IpAddr, Ipv4Addr, Ipv6Addr};

/// Whether an address is one a stranger's web server could legitimately live on.
pub fn is_public_address(ip: IpAddr) -> bool {
    match ip {
        IpAddr::V4(v4) => is_public_v4(v4),
        IpAddr::V6(v6) => match v6.to_ipv4_mapped() {
            Some(mapped) => is_public_v4(mapped),
            None => is_public_v6(v6),
        },
    }
}

fn is_public_v4(ip: Ipv4Addr) -> bool {
    let [a, b, c, _] = ip.octets();
    !(ip.is_private()
        || ip.is_loopback()
        || ip.is_link_local()
        || ip.is_unspecified()
        || ip.is_broadcast()
        || ip.is_multicast()
        || ip.is_documentation()
        || a == 0
        // Carrier-grade NAT, 100.64.0.0/10.
        || (a == 100 && (64..128).contains(&b))
        // IETF protocol assignments, 192.0.0.0/24, and benchmarking, 198.18.0.0/15.
        || (a == 192 && b == 0 && c == 0)
        || (a == 198 && (18..20).contains(&b))
        // Reserved for future use, 240.0.0.0/4.
        || a >= 240)
}

fn is_public_v6(ip: Ipv6Addr) -> bool {
    let [first, second, ..] = ip.segments();
    !(ip.is_loopback()
        || ip.is_unspecified()
        || ip.is_multicast()
        // Unique local fc00::/7 and link-local fe80::/10.
        || (first & 0xfe00) == 0xfc00
        || (first & 0xffc0) == 0xfe80
        // Documentation 2001:db8::/32.
        || (first == 0x2001 && second == 0x0db8)
        // Addresses that carry an IPv4 one a gateway would deliver to: NAT64 64:ff9b::/32 and 6to4 2002::/16.
        || (first == 0x0064 && second == 0xff9b)
        || first == 0x2002)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ip(text: &str) -> IpAddr {
        text.parse().unwrap()
    }

    #[test]
    fn refuses_loopback_private_and_link_local_addresses() {
        for text in [
            "127.0.0.1",
            "10.0.0.5",
            "172.16.3.4",
            "192.168.1.1",
            "169.254.169.254",
            "100.64.0.1",
            "0.0.0.0",
            "::1",
            "fd00::1",
            "fe80::1",
        ] {
            assert!(!is_public_address(ip(text)), "{text} should be refused");
        }
    }

    #[test]
    fn refuses_a_private_address_hidden_in_an_ipv4_mapped_ipv6() {
        assert!(!is_public_address(ip("::ffff:127.0.0.1")));
        assert!(!is_public_address(ip("::ffff:10.1.2.3")));
        assert!(!is_public_address(ip("64:ff9b::7f00:1")));
        assert!(!is_public_address(ip("2002:7f00:1::")));
    }

    #[test]
    fn allows_ordinary_public_addresses() {
        assert!(is_public_address(ip("93.184.216.34")));
        assert!(is_public_address(ip("2606:4700:4700::1111")));
    }
}
