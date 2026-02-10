import requests
from datetime import datetime
from requests.auth import HTTPBasicAuth
import pandas as pd
import numpy as np
import time

# Freshdesk API configuration (from config / .env)
try:
    from config import FRESHDESK_DOMAIN, FRESHDESK_API_KEY, BASE_URL
except ImportError:
    import sys as _sys
    import os as _os
    _backend = _os.path.dirname(_os.path.dirname(_os.path.abspath(__file__)))
    if _backend not in _sys.path:
        _sys.path.insert(0, _backend)
    from config import FRESHDESK_DOMAIN, FRESHDESK_API_KEY, BASE_URL

API_KEY = FRESHDESK_API_KEY

def get_all_tickets(domain, api_key, updated_since):
    """
    Fetch all tickets from Freshdesk API with rate limiting and retry logic.
    
    Parameters:
    -----------
    domain : str
        Freshdesk domain
    api_key : str
        Freshdesk API key
    updated_since : str
        ISO format date string for filtering tickets
        
    Returns:
    --------
    list: List of ticket dictionaries
    """
    page = 1
    all_tickets = []
    max_retries = 3
    retry_delay = 1  # Start with 1 second delay
    
    while True:
        url = BASE_URL + "/tickets"
        params = {
            "updated_since": updated_since,
            "page": page,
            "per_page": 100
        }
        
        retries = 0
        while retries < max_retries:
            try:
                r = requests.get(
                    url,
                    auth=HTTPBasicAuth(api_key, "X"),
                    params=params
                )
                
                # Check for rate limiting (429)
                if r.status_code == 429:
                    retry_after = int(r.headers.get('Retry-After', retry_delay))
                    print(f"Rate limit error (429) on page {page}. Waiting {retry_after} seconds before retry {retries + 1}/{max_retries}...")
                    time.sleep(retry_after)
                    retries += 1
                    retry_delay *= 2  # Exponential backoff
                    continue
                
                r.raise_for_status()
                
                data = r.json()
                if not data:
                    print(f"Total tickets fetched: {len(all_tickets)}")
                    return all_tickets
                
                all_tickets.extend(data)
                
                # Reset retry delay on success
                retry_delay = 1
                
                # Add delay between requests to avoid rate limiting
                time.sleep(0.5)  # 500ms delay between pages
                
                page += 1
                break  # Success, exit retry loop
                
            except requests.exceptions.HTTPError as e:
                if e.response.status_code == 429:
                    retry_after = int(e.response.headers.get('Retry-After', retry_delay))
                    print(f"Rate limit error (429) on page {page}. Waiting {retry_after} seconds before retry {retries + 1}/{max_retries}...")
                    time.sleep(retry_after)
                    retries += 1
                    retry_delay *= 2
                    if retries >= max_retries:
                        print(f"Max retries reached. Returning {len(all_tickets)} tickets fetched so far.")
                        return all_tickets
                else:
                    raise
            except Exception as e:
                print(f"Error fetching tickets on page {page}: {e}")
                if retries >= max_retries - 1:
                    print(f"Max retries reached. Returning {len(all_tickets)} tickets fetched so far.")
                    return all_tickets
                time.sleep(retry_delay)
                retries += 1
                retry_delay *= 2
    
    print(f"Total tickets fetched: {len(all_tickets)}")
    return all_tickets

def get_groups():
    url = BASE_URL + "/groups"

    response = requests.get(
        url,
        auth=(API_KEY, "X"),
        headers={"Content-Type": "application/json"}
    )
    response.raise_for_status()

    groups = response.json()

    return {
        group["id"]: {
            "name": group["name"],
            "pod_lead": (
                group["description"]
                .upper()
                .split("POD LEAD:")[1]
                .strip()
                if group.get("description") and "POD LEAD:" in group["description"].upper()
                else None
            )
        }
        for group in groups
    }


def get_all_agents():
    all_agents = []
    page = 1

    while True:
        
        url = f"{BASE_URL}/agents?page={page}"
        response = requests.get(
            url,
            auth=(API_KEY, "X"),
            headers={"Content-Type": "application/json"}
        )
        response.raise_for_status()

        agents = response.json()

        if not agents:   # No more data
            break

        all_agents.extend(agents)
        page += 1



    all_agents = { agent['id']: agent['contact']['name'] for agent in all_agents }
    return all_agents

status_map = {
    2: "Open",
    3: "Pending",
    4: "Resolved",
    5: "Closed"
}

priority_map = {
    1: "Low",
    2: "Medium",
    3: "High",
    4: "Urgent"
}

# Lazy-loaded mappings with caching
_group_mapping_cache = None
_agents_mapping_cache = None

def get_group_mapping():
    """Get group mapping with lazy loading and error handling"""
    global _group_mapping_cache
    if _group_mapping_cache is None:
        try:
            _group_mapping_cache = get_groups()
        except Exception as e:
            print(f"Warning: Failed to fetch groups from Freshdesk API: {e}")
            print("Using empty group mapping. The application will continue but group names may not be available.")
            _group_mapping_cache = {}
    return _group_mapping_cache

def get_agents_mapping():
    """Get agents mapping with lazy loading and error handling"""
    global _agents_mapping_cache
    if _agents_mapping_cache is None:
        try:
            _agents_mapping_cache = get_all_agents()
        except Exception as e:
            print(f"Warning: Failed to fetch agents from Freshdesk API: {e}")
            print("Using empty agents mapping. The application will continue but agent names may not be available.")
            _agents_mapping_cache = {}
    return _agents_mapping_cache

# For backward compatibility - these will be initialized lazily when first accessed
# Note: These are now functions, so code using them needs to call them as functions
# But we'll keep the old variable names for compatibility where possible
def _init_mappings():
    """Initialize mappings on first access"""
    global group_mapping, agents_mapping
    if 'group_mapping' not in globals() or group_mapping is None:
        group_mapping = get_group_mapping()
    if 'agents_mapping' not in globals() or agents_mapping is None:
        agents_mapping = get_agents_mapping()

# Initialize with lazy loading - will be populated on first use
# This prevents import-time API calls that could fail and block app startup
def _lazy_init_group_mapping():
    """Lazy initialization of group_mapping"""
    global group_mapping
    if not group_mapping or group_mapping == {}:
        group_mapping = get_group_mapping()
    return group_mapping

def _lazy_init_agents_mapping():
    """Lazy initialization of agents_mapping"""
    global agents_mapping
    if not agents_mapping or agents_mapping == {}:
        agents_mapping = get_agents_mapping()
    return agents_mapping

# Initialize with empty dicts to avoid import-time errors
group_mapping = {}
agents_mapping = {}

def get_all_tickets_df(updated_since="2025-09-01T00:00:00Z"):

    all_tickets = get_all_tickets(FRESHDESK_DOMAIN, FRESHDESK_API_KEY, updated_since)

    all_tickets_df = pd.json_normalize(all_tickets, sep="_")

    columns_needed = ["id","group_id","priority","is_escalated","responder_id","status","due_by","fr_due_by","type","created_at","updated_at","custom_fields_cf_client","custom_fields_cf_issue_owner_test","custom_fields_cf_issue_related_to_by_customer","custom_fields_cf_issue_sub_cateogry","custom_fields_cf_pending_on","custom_fields_cf_issue_category"]

    all_tickets_df = all_tickets_df[columns_needed]

    all_tickets_df['priority'] = all_tickets_df['priority'].map(priority_map)
    all_tickets_df['status'] = all_tickets_df['status'].map(status_map)
    
    # Map is_escalated to string values if it exists
    if 'is_escalated' in all_tickets_df.columns:
        all_tickets_df['is_escalated'] = all_tickets_df['is_escalated'].map(lambda x: "sla_violated" if x else "within_sla")

    # Initialize mappings lazily when actually needed
    _lazy_init_group_mapping()
    _lazy_init_agents_mapping()

    all_tickets_df["group_name"] = all_tickets_df["group_id"].map(
        lambda x: group_mapping.get(x, {}).get("name")
    )

    all_tickets_df["pod_lead"] = all_tickets_df["group_id"].map(
        lambda x: group_mapping.get(x, {}).get("pod_lead")
    )
    all_tickets_df['responder_id'] = all_tickets_df['responder_id'].map(agents_mapping)
    all_tickets_df = all_tickets_df[all_tickets_df['group_name'].isin(["Omni POD 1","Omni POD 2","Omni POD 3","Omni POD 4"])]
    all_tickets_df['group_name'] = all_tickets_df['group_name'].str.replace('Omni', '')

    all_tickets_df.rename(columns={'custom_fields_cf_client':'client','custom_fields_cf_issue_owner_test':'issue_owner','custom_fields_cf_issue_related_to_by_customer':'issue_related_to','custom_fields_cf_issue_category':'issue_category','custom_fields_cf_issue_sub_cateogry':'issue_sub_category','custom_fields_cf_pending_on':'pending_on'},inplace=True)


    all_tickets_df['updated_at'] = pd.to_datetime(all_tickets_df['updated_at'], utc=True).dt.tz_convert('Asia/Kolkata')
    all_tickets_df['created_at'] = pd.to_datetime(all_tickets_df['created_at'], utc=True).dt.tz_convert('Asia/Kolkata')       
    all_tickets_df['due_by'] = pd.to_datetime(all_tickets_df['due_by'], utc=True).dt.tz_convert('Asia/Kolkata')
    all_tickets_df['fr_due_by'] = pd.to_datetime(all_tickets_df['fr_due_by'], utc=True).dt.tz_convert('Asia/Kolkata')         

    return all_tickets_df


def get_open_tickets():
    """
    Fetch all open and pending tickets from Freshdesk API with rate limiting and retry logic.
    For live data, this includes both Open (status 2) and Pending (status 3) tickets.
    
    Returns:
        list: List of open and pending ticket dictionaries
    """
    url = BASE_URL + "/tickets"
    
    open_statuses = [2, 3]  # Open (2), Pending (3) - both included for live data
    page = 1
    all_tickets = []
    max_retries = 3
    retry_delay = 1  # Start with 1 second delay
    
    while True:
        params = {
            "page": page,
            "per_page": 100
        }
        
        retries = 0
        while retries < max_retries:
            try:
                response = requests.get(
                    url,
                    auth=(API_KEY, "X"),
                    params=params
                )
                
                # Handle rate limiting (429)
                if response.status_code == 429:
                    retry_after = int(response.headers.get('Retry-After', retry_delay))
                    print(f"Rate limit hit. Waiting {retry_after} seconds before retry...")
                    time.sleep(retry_after)
                    retries += 1
                    retry_delay *= 2  # Exponential backoff
                    continue
                
                response.raise_for_status()
                
                tickets = response.json()
                if not tickets:
                    print(f"Total open tickets: {len(all_tickets)}")
                    return all_tickets
                
                # Filter open and pending tickets
                for t in tickets:
                    if t["status"] in open_statuses:
                        all_tickets.append(t)
                
                # Reset retry delay on success
                retry_delay = 1
                
                # Add delay between requests to avoid rate limiting
                time.sleep(0.5)  # 500ms delay between pages
                
                page += 1
                break  # Success, exit retry loop
                
            except requests.exceptions.HTTPError as e:
                if e.response.status_code == 429:
                    retry_after = int(e.response.headers.get('Retry-After', retry_delay))
                    print(f"Rate limit error (429). Waiting {retry_after} seconds before retry {retries + 1}/{max_retries}...")
                    time.sleep(retry_after)
                    retries += 1
                    retry_delay *= 2
                    if retries >= max_retries:
                        print(f"Max retries reached. Returning {len(all_tickets)} tickets fetched so far.")
                        return all_tickets
                else:
                    raise
            except Exception as e:
                print(f"Error fetching tickets: {e}")
                if retries >= max_retries - 1:
                    print(f"Max retries reached. Returning {len(all_tickets)} tickets fetched so far.")
                    return all_tickets
                time.sleep(retry_delay)
                retries += 1
                retry_delay *= 2
    
    print(f"Total open and pending tickets: {len(all_tickets)}")
    return all_tickets


def get_open_tickets_df():
    """
    Get DataFrame of open and pending tickets from Freshdesk API.
    For live data, this includes both Open and Pending status tickets.
    """
    try:
        all_tickets = get_open_tickets()
        if not all_tickets:
            print("No open or pending tickets found. Returning empty DataFrame.")
            columns = ["id", "group_id", "priority","is_escalated" ,"responder_id", "status", "due_by", "fr_due_by", "type", "created_at", "updated_at", "client", "issue_owner", "issue_related_to", "issue_sub_category", "pending_on", "group_name", "pod_lead"]
            return pd.DataFrame(columns=columns)
        
        all_tickets_df = pd.json_normalize(all_tickets, sep="_")

        columns_needed = columns_needed = ["id","group_id","priority","is_escalated","responder_id","status","due_by","fr_due_by","type","created_at","updated_at","custom_fields_cf_client","custom_fields_cf_issue_owner_test","custom_fields_cf_issue_related_to_by_customer","custom_fields_cf_issue_category","custom_fields_cf_issue_sub_cateogry","custom_fields_cf_pending_on"]

        all_tickets_df = all_tickets_df[columns_needed]

        all_tickets_df['priority'] = all_tickets_df['priority'].map(priority_map)
        all_tickets_df['status'] = all_tickets_df['status'].map(status_map)

        # Initialize mappings lazily when actually needed
        _lazy_init_group_mapping()
        _lazy_init_agents_mapping()

        all_tickets_df["group_name"] = all_tickets_df["group_id"].map(
            lambda x: group_mapping.get(x, {}).get("name")
        )

        all_tickets_df["pod_lead"] = all_tickets_df["group_id"].map(
            lambda x: group_mapping.get(x, {}).get("pod_lead")
        )
        print("Group names:")
        print(all_tickets_df['group_name'].unique())
        print("Statuses:")
        print(all_tickets_df['status'].unique())

        all_tickets_df['responder_id'] = all_tickets_df['responder_id'].map(agents_mapping)
        all_tickets_df = all_tickets_df[all_tickets_df['group_name'].isin(["Omni POD 1","Omni POD 2","Omni POD 3","Omni POD 4"])]
        all_tickets_df['group_name'] = all_tickets_df['group_name'].str.replace('Omni', '')

        all_tickets_df['is_escalated'] = all_tickets_df['is_escalated'].map(lambda x: "sla_violated" if x else  "within_sla")

        all_tickets_df.rename(columns={'custom_fields_cf_client':'client','custom_fields_cf_issue_owner_test':'issue_owner','custom_fields_cf_issue_related_to_by_customer':'issue_related_to','custom_fields_cf_issue_sub_cateogry':'issue_sub_category','custom_fields_cf_pending_on':'pending_on','custom_fields_cf_issue_category':'issue_category'},inplace=True)

        all_tickets_df['updated_at'] = pd.to_datetime(all_tickets_df['updated_at'], utc=True).dt.tz_convert('Asia/Kolkata')
        all_tickets_df['created_at'] = pd.to_datetime(all_tickets_df['created_at'], utc=True).dt.tz_convert('Asia/Kolkata')       
        all_tickets_df['due_by'] = pd.to_datetime(all_tickets_df['due_by'], utc=True).dt.tz_convert('Asia/Kolkata')
        all_tickets_df['fr_due_by'] = pd.to_datetime(all_tickets_df['fr_due_by'], utc=True).dt.tz_convert('Asia/Kolkata')  

        return all_tickets_df
    except Exception as e:
        print(f"Error processing open tickets DataFrame: {e}")
        import traceback
        traceback.print_exc()
        # Return empty DataFrame with expected columns
        columns = ["id", "group_id", "priority", "is_escalated", "responder_id", "status", "due_by", "fr_due_by", "type", "created_at", "updated_at", "client", "issue_owner", "issue_related_to", "issue_sub_category", "pending_on", "issue_category", "group_name", "pod_lead"]
        return pd.DataFrame(columns=columns)