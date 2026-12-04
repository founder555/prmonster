#!/bin/sh
# SSRF wall on the box: the browserless network (172.30.0.0/24) may not reach private, loopback, link-local,
# CGNAT (Alibaba metadata 100.100.100.200, internal DNS 100.100.2.x) or reserved ranges. Docker never flushes DOCKER-USER.
set -e
NET=172.30.0.0/24
iptables -N DOCKER-USER 2>/dev/null || true
iptables -N PRM-EGRESS 2>/dev/null || iptables -F PRM-EGRESS
iptables -C DOCKER-USER -s $NET -j PRM-EGRESS 2>/dev/null || iptables -I DOCKER-USER 1 -s $NET -j PRM-EGRESS
iptables -A PRM-EGRESS -m conntrack --ctstate ESTABLISHED,RELATED -j RETURN
for n in 0.0.0.0/8 10.0.0.0/8 100.64.0.0/10 127.0.0.0/8 169.254.0.0/16 172.16.0.0/12 192.0.0.0/24 192.168.0.0/16 198.18.0.0/15 224.0.0.0/4 240.0.0.0/4; do
  iptables -A PRM-EGRESS -d $n -j REJECT
done
iptables -A PRM-EGRESS -j RETURN
# The container opening connections to the host itself (INPUT via the bridge gateway): refused.
iptables -C INPUT -s $NET -m conntrack --ctstate NEW -j REJECT 2>/dev/null || iptables -I INPUT 1 -s $NET -m conntrack --ctstate NEW -j REJECT
